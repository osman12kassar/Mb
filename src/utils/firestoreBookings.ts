import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { Appointment, Currency, ServiceType } from '../types';
import { db, handleFirestoreError, OperationType } from '../firebase';

const BOOKED_SLOTS_COLLECTION = 'bookedSlots';
const APPOINTMENTS_COLLECTION = 'appointments';

export function buildSlotDocId(dateStr: string, time24: string): string {
  return `${dateStr}_${time24.replace(':', '-')}`;
}

function isValidServiceType(value: unknown): value is ServiceType {
  return (
    value === 'hair' ||
    value === 'beard' ||
    value === 'hair_beard' ||
    value === 'full_package'
  );
}

/**
 * Subscribe to booked slot locks for a single date (non-PII, used by ?book=true to block taken times).
 */
export function subscribeBookedSlotsForDate(
  dateStr: string,
  onUpdate: (bookedTimes: Set<string>) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, BOOKED_SLOTS_COLLECTION),
    where('status', '==', 'booked'),
    where('date', '==', dateStr),
    limit(60)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const times = new Set<string>();
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        if (typeof data.time === 'string') {
          times.add(data.time);
        }
      });
      onUpdate(times);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, BOOKED_SLOTS_COLLECTION);
      } catch {
        // Keep listener error contained for graceful UI fallback
      }
    }
  );
}

/**
 * Subscribe to salon appointments for live sync into the owner dashboard and schedule slots.
 */
export function subscribeSalonAppointments(
  onUpdate: (appointments: Appointment[]) => void
): Unsubscribe {
  const q = query(
    collection(db, APPOINTMENTS_COLLECTION),
    where('status', 'in', ['pending', 'completed']),
    limit(200)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: Appointment[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        if (
          typeof d.customerName !== 'string' ||
          typeof d.date !== 'string' ||
          typeof d.time !== 'string'
        ) {
          return;
        }
        const createdAtIso =
          d.createdAt && typeof d.createdAt.toDate === 'function'
            ? (d.createdAt.toDate() as Date).toISOString()
            : new Date().toISOString();

        items.push({
          id: typeof d.id === 'string' && d.id ? d.id : docSnap.id,
          customerName: d.customerName,
          phone: typeof d.phone === 'string' ? d.phone : '',
          date: d.date,
          time: d.time,
          service: isValidServiceType(d.service) ? d.service : 'hair',
          status: d.status === 'completed' ? 'completed' : 'pending',
          notes: typeof d.notes === 'string' ? d.notes : '',
          paidAmount:
            typeof d.paidAmount === 'number' && Number.isFinite(d.paidAmount)
              ? d.paidAmount
              : undefined,
          paidCurrency: d.paidCurrency === 'LBP' ? 'LBP' : 'USD',
          createdAt: createdAtIso,
        });
      });
      onUpdate(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, APPOINTMENTS_COLLECTION);
      } catch {
        // Keep listener error contained for offline resilience
      }
    }
  );
}

/**
 * Atomically create both the non-PII slot lock and the appointment record in Firestore.
 * Uses deterministic slotId so Firestore rejects double-bookings atomically.
 */
export async function createBookingAtomic(params: {
  id?: string;
  customerName: string;
  phone: string;
  date: string;
  time: string;
  service: ServiceType;
  notes?: string;
  source: 'customer' | 'owner';
}): Promise<{ id: string; slotId: string }> {
  const slotId = buildSlotDocId(params.date, params.time);
  const appointmentId = params.id && /^[a-zA-Z0-9_-]+$/.test(params.id) ? params.id : slotId;

  const cleanName = params.customerName.trim().slice(0, 80);
  const cleanPhone = params.phone.trim().slice(0, 32);
  const cleanNotes = (params.notes ?? '').trim().slice(0, 200);

  const batch = writeBatch(db);
  const slotRef = doc(db, BOOKED_SLOTS_COLLECTION, slotId);
  const apptRef = doc(db, APPOINTMENTS_COLLECTION, appointmentId);

  batch.set(slotRef, {
    date: params.date,
    time: params.time,
    service: params.service,
    status: 'booked',
    createdAt: serverTimestamp(),
  });

  const payload: Record<string, unknown> = {
    id: appointmentId,
    customerName: cleanName,
    phone: cleanPhone,
    date: params.date,
    time: params.time,
    service: params.service,
    status: 'pending',
    source: params.source,
    createdAt: serverTimestamp(),
  };
  if (cleanNotes) {
    payload.notes = cleanNotes;
  }

  batch.set(apptRef, payload);

  try {
    await batch.commit();
    return { id: appointmentId, slotId };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${APPOINTMENTS_COLLECTION}/${appointmentId}`);
  }
}

export async function updateAppointmentInFirestore(
  id: string,
  prev: Pick<Appointment, 'date' | 'time' | 'service'>,
  patch: Partial<Appointment>
): Promise<void> {
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) return;
  const batch = writeBatch(db);
  const apptRef = doc(db, APPOINTMENTS_COLLECTION, id);

  const nextDate = patch.date ?? prev.date;
  const nextTime = patch.time ?? prev.time;
  const nextService = patch.service ?? prev.service;
  const slotChanged = nextDate !== prev.date || nextTime !== prev.time;

  if (slotChanged) {
    const oldSlotId = buildSlotDocId(prev.date, prev.time);
    const newSlotId = buildSlotDocId(nextDate, nextTime);
    batch.delete(doc(db, BOOKED_SLOTS_COLLECTION, oldSlotId));
    batch.set(doc(db, BOOKED_SLOTS_COLLECTION, newSlotId), {
      date: nextDate,
      time: nextTime,
      service: nextService,
      status: 'booked',
      createdAt: serverTimestamp(),
    });
  }

  const updateFields: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof patch.customerName === 'string') {
    updateFields.customerName = patch.customerName.trim().slice(0, 80);
  }
  if (typeof patch.phone === 'string') {
    updateFields.phone = patch.phone.trim().slice(0, 32);
  }
  if (typeof patch.date === 'string') updateFields.date = patch.date;
  if (typeof patch.time === 'string') updateFields.time = patch.time;
  if (patch.service && isValidServiceType(patch.service)) {
    updateFields.service = patch.service;
  }
  if (typeof patch.notes === 'string') {
    updateFields.notes = patch.notes.trim().slice(0, 200);
  }

  batch.update(apptRef, updateFields);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${APPOINTMENTS_COLLECTION}/${id}`);
  }
}

export async function updateAppointmentStatusPaymentInFirestore(
  id: string,
  patch: { status?: 'pending' | 'completed'; paidAmount?: number; paidCurrency?: Currency }
): Promise<void> {
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) return;
  const batch = writeBatch(db);
  const apptRef = doc(db, APPOINTMENTS_COLLECTION, id);
  const fields: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.status === 'pending' || patch.status === 'completed') {
    fields.status = patch.status;
  }
  if (typeof patch.paidAmount === 'number' && Number.isFinite(patch.paidAmount)) {
    fields.paidAmount = Math.max(0, patch.paidAmount);
  }
  if (patch.paidCurrency === 'USD' || patch.paidCurrency === 'LBP') {
    fields.paidCurrency = patch.paidCurrency;
  }
  batch.update(apptRef, fields);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${APPOINTMENTS_COLLECTION}/${id}`);
  }
}

export async function deleteAppointmentInFirestore(
  id: string,
  dateStr: string,
  time24: string
): Promise<void> {
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) return;
  const slotId = buildSlotDocId(dateStr, time24);
  const batch = writeBatch(db);
  batch.delete(doc(db, APPOINTMENTS_COLLECTION, id));
  batch.delete(doc(db, BOOKED_SLOTS_COLLECTION, slotId));

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${APPOINTMENTS_COLLECTION}/${id}`);
  }
}
