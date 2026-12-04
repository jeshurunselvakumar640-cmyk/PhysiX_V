/**
 * PhysiX — Experiment Notes Service
 * Per-experiment, per-user notes stored in Firestore under
 * users/{uid}/experiments/{expId}/notes/{noteId}
 */

import {
  doc,
  collection,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  getDoc,
  getDocs,
  query,
  orderBy,
  serverTimestamp,
  Timestamp
} from "firebase/firestore";
import { db, auth } from "./firebase.js";

const COLLECTION_PATH = (uid, expId) => collection(db, "users", uid, "experiments", expId, "notes");
const DOC_PATH = (uid, expId, noteId) => doc(db, "users", uid, "experiments", expId, "notes", noteId);

/**
 * Get all notes for an experiment and user.
 * Returns array of note objects sorted by updatedAt desc.
 */
export async function getExperimentNotes(uid, expId) {
  if (!uid || !expId) return [];
  try {
    const q = query(COLLECTION_PATH(uid, expId), orderBy("updatedAt", "desc"));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({
      id: d.id,
      ...d.data(),
      createdAt: d.data().createdAt?.toDate?.() || d.data().createdAt,
      updatedAt: d.data().updatedAt?.toDate?.() || d.data().updatedAt
    }));
  } catch (e) {
    console.error("[Notes] getExperimentNotes error:", e);
    return [];
  }
}

/**
 * Create a new note for an experiment.
 * Returns the created note object or null on failure.
 */
export async function createExperimentNote(uid, expId, { title = "", content = "" } = {}) {
  if (!uid || !expId) return null;
  try {
    const now = serverTimestamp();
    const data = {
      title: String(title).trim(),
      content: String(content).trim(),
      createdAt: now,
      updatedAt: now
    };
    const ref = await addDoc(COLLECTION_PATH(uid, expId), data);
    const snap = await getDoc(ref);
    return { id: ref.id, ...snap.data(), createdAt: now, updatedAt: now };
  } catch (e) {
    console.error("[Notes] createExperimentNote error:", e);
    return null;
  }
}

/**
 * Update an existing note.
 */
export async function updateExperimentNote(uid, expId, noteId, updates = {}) {
  if (!uid || !expId || !noteId) return false;
  try {
    const ref = DOC_PATH(uid, expId, noteId);
    await updateDoc(ref, {
      ...updates,
      updatedAt: serverTimestamp()
    });
    return true;
  } catch (e) {
    console.error("[Notes] updateExperimentNote error:", e);
    return false;
  }
}

/**
 * Delete a note.
 */
export async function deleteExperimentNote(uid, expId, noteId) {
  if (!uid || !expId || !noteId) return false;
  try {
    await deleteDoc(DOC_PATH(uid, expId, noteId));
    return true;
  } catch (e) {
    console.error("[Notes] deleteExperimentNote error:", e);
    return false;
  }
}

/**
 * Get a single note by ID.
 */
export async function getExperimentNote(uid, expId, noteId) {
  if (!uid || !expId || !noteId) return null;
  try {
    const snap = await getDoc(DOC_PATH(uid, expId, noteId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...snap.data() };
  } catch (e) {
    console.error("[Notes] getExperimentNote error:", e);
    return null;
  }
}
