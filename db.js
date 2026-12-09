// Persistent database using MongoDB Atlas (free tier).
// This replaces the earlier local JSON-file version — a local file doesn't
// survive redeploys on most hosts, so a real hosted database is needed
// once the app goes live for other people to use.
const { MongoClient } = require('mongodb');

let client;
let db;

async function connectDb() {
  if (db) return db;

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI is not set. Add it to your .env file (see .env.example).');
  }

  client = new MongoClient(uri);
  await client.connect();
  db = client.db('fitscore');

  // Helpful lookup speed, not required to function
  await db.collection('users').createIndex({ emailLower: 1 }, { unique: true });
  await db.collection('reports').createIndex({ userId: 1 });

  console.log('Connected to MongoDB');
  return db;
}

async function getUsers() {
  const database = await connectDb();
  return database.collection('users');
}

async function getReports() {
  const database = await connectDb();
  return database.collection('reports');
}

module.exports = { connectDb, getUsers, getReports };
