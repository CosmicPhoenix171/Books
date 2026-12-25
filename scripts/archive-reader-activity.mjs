// Optional daily job on a trusted host with application default credentials.
// Uses the same per-book, per-day atomic updates as the automatic admin visit.
import {initializeApp,applicationDefault,deleteApp} from 'firebase-admin/app';
import {getDatabase} from 'firebase-admin/database';
import {archive} from '../assets/reader-archive.js';
const databaseURL=process.env.BOOKS_DATABASE_URL;
if(!databaseURL)throw new Error('Set BOOKS_DATABASE_URL for the Books database');
const app=initializeApp({credential:applicationDefault(),databaseURL});
try{
  const db=getDatabase(app);
  await archive(Date.now(),async cutoff=>
    (await db.ref('readerActivity').orderByChild('at').endBefore(cutoff).get()).val(),
    changes=>db.ref().update(changes));
}finally{await deleteApp(app)}
