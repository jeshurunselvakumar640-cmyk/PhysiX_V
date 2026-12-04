/**
 * PhysiX — Experiment Notes Service
 * Per-experiment, per-user notes stored in Firestore under
 * users/{uid}/experiments/{expId}/notes/{noteId}
 */

import {
  doc,
  collection,
  addDoc,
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

function assertNoteAccess(uid, expId) {
  if (!uid || !expId) {
    throw new Error("A signed-in user and experiment are required to access notes.");
  }
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error("You must be signed in to this account to access these notes.");
  }
}

/**
 * Get all notes for an experiment and user.
 * Returns array of note objects sorted by updatedAt desc.
 */
export async function getExperimentNotes(uid, expId) {
  assertNoteAccess(uid, expId);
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
    throw e;
  }
}

/**
 * Create a new note for an experiment.
 * Returns the created note object and rejects if the Firestore write fails.
 */
export async function createExperimentNote(uid, expId, { title = "", content = "" } = {}) {
  assertNoteAccess(uid, expId);
  try {
    const now = Timestamp.now();
    const data = {
      title: String(title).trim(),
      content: String(content).trim(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    const ref = await addDoc(COLLECTION_PATH(uid, expId), data);
    return { id: ref.id, title: data.title, content: data.content, createdAt: now, updatedAt: now };
  } catch (e) {
    console.error("[Notes] createExperimentNote error:", e);
    throw e;
  }
}

/**
 * Update an existing note.
 */
export async function updateExperimentNote(uid, expId, noteId, updates = {}) {
  assertNoteAccess(uid, expId);
  if (!noteId) throw new Error("A note ID is required to update a note.");
  try {
    const data = {};
    if (Object.prototype.hasOwnProperty.call(updates, "title")) data.title = String(updates.title).trim();
    if (Object.prototype.hasOwnProperty.call(updates, "content")) data.content = String(updates.content).trim();
    if (Object.keys(data).length === 0) throw new Error("At least one note field is required to update a note.");
    const ref = DOC_PATH(uid, expId, noteId);
    await updateDoc(ref, {
      ...data,
      updatedAt: serverTimestamp()
    });
    return true;
  } catch (e) {
    console.error("[Notes] updateExperimentNote error:", e);
    throw e;
  }
}

/**
 * Delete a note.
 */
export async function deleteExperimentNote(uid, expId, noteId) {
  assertNoteAccess(uid, expId);
  if (!noteId) throw new Error("A note ID is required to delete a note.");
  try {
    await deleteDoc(DOC_PATH(uid, expId, noteId));
    return true;
  } catch (e) {
    console.error("[Notes] deleteExperimentNote error:", e);
    throw e;
  }
}

/**
 * Get a single note by ID.
 */
export async function getExperimentNote(uid, expId, noteId) {
  assertNoteAccess(uid, expId);
  if (!noteId) throw new Error("A note ID is required to read a note.");
  try {
    const snap = await getDoc(DOC_PATH(uid, expId, noteId));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      id: snap.id,
      ...data,
      createdAt: data.createdAt?.toDate?.() || data.createdAt,
      updatedAt: data.updatedAt?.toDate?.() || data.updatedAt
    };
  } catch (e) {
    console.error("[Notes] getExperimentNote error:", e);
    throw e;
  }
}
