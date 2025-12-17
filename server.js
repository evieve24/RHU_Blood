// server.js
require('dotenv').config();
const express = require('express');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'super-secret-key';
const DB_PATH = path.join(__dirname, 'data', 'db.json');

// ---------- UTIL ----------
function ensureDb() {
  if (!fs.existsSync(path.dirname(DB_PATH))) {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  }
  if (!fs.existsSync(DB_PATH)) {
    fs.writeFileSync(DB_PATH, JSON.stringify({
      users: [
        {
          id: 1,
          username: 'admin',
          password: bcrypt.hashSync('admin123', 10),
          type: 'admin',
          fullname: 'Administrator',
          email: 'admin@rhukatipunan.gov.ph',
          contact: '',
          gender: 'Male',
          previousDonations: 0,
          registeredAt: new Date().toISOString(),
          donationHistory: []
        }
      ],
      schedules: [],
      appointments: [],
      notifications: [], // {id, for:'admin'|'donor:<username>'|'donor:*', message, time, read:false}
      messages: [], // {id, from, to, text, time, read:false}
      deleted: { schedules: [], appointments: [], donors: [] },
      counters: { scheduleId: 0, appointmentId: 0, notificationId: 0, messageId: 0, userId: 1 }
    }, null, 2));
  }
}

function readDb() {
  ensureDb();
  return JSON.parse(fs.readFileSync(DB_PATH, 'utf-8'));
}

function writeDb(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
}

function authMiddleware(req, res, next) {
  const hdr = req.headers.authorization || '';
  const token = hdr.startsWith('Bearer ') ? hdr.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Missing token' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

function isAdmin(req, res, next) {
  if (req.user?.type === 'admin') return next();
  return res.status(403).json({ error: 'Admin only' });
}

// ---------- APP ----------
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ---------- AUTH ----------
app.post('/api/auth/signup', (req, res) => {
  const { username, password, fullname, email, contact, gender } = req.body;
  if (!username || !password || !fullname || !email || !contact || !gender) {
    return res.status(400).json({ error: 'All fields are required' });
  }
  if (!/^09\d{9}$/.test(contact)) {
    return res.status(400).json({ error: 'Invalid PH mobile number (09XXXXXXXXX)' });
  }
  const db = readDb();
  if (db.users.find(u => u.username === username)) {
    return res.status(409).json({ error: 'Username already exists' });
  }
  const id = ++db.counters.userId;
  const newUser = {
    id, username,
    password: bcrypt.hashSync(password, 10),
    type: 'donor',
    fullname, email, contact, gender,
    previousDonations: 0,
    registeredAt: new Date().toISOString(),
    donationHistory: []
  };
  db.users.push(newUser);

  const nid = ++db.counters.notificationId;
  db.notifications.push({
    id: nid,
    for: 'admin',
    message: `New donor registered: ${fullname} (${username})`,
    time: new Date().toISOString(),
    read: false
  });

  writeDb(db);
  const token = jwt.sign({ id, username, type: 'donor' }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, user: { id, username, type: 'donor', fullname, email, contact, gender } });
});

app.post('/api/auth/login', (req, res) => {
  const { username, password, type } = req.body;
  if (!username || !password || !type) {
    return res.status(400).json({ error: 'Username, password, type required' });
  }
  const db = readDb();
  const user = db.users.find(u => u.username === username && u.type === type);
  if (!user || !bcrypt.compareSync(password, user.password)) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  const token = jwt.sign({ id: user.id, username, type }, JWT_SECRET, { expiresIn: '7d' });
  res.json({
    token,
    user: { id: user.id, username, type, fullname: user.fullname, email: user.email, contact: user.contact, gender: user.gender }
  });
});

// ---------- PROFILE ----------
app.get('/api/profile', authMiddleware, (req, res) => {
  const db = readDb();
  const user = db.users.find(u => u.id === req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  const completed = db.appointments.filter(a => a.donorUsername === user.username && a.status === 'completed').length;
  const totalDonations = (user.previousDonations || 0) + completed;
  res.json({
    username: user.username,
    fullname: user.fullname,
    email: user.email,
    contact: user.contact,
    gender: user.gender,
    previousDonations: user.previousDonations,
    totalDonations
  });
});

// ---------- SCHEDULES ----------
app.get('/api/schedules', authMiddleware, (req, res) => {
  const db = readDb();
  res.json(db.schedules);
});

app.post('/api/schedules', authMiddleware, isAdmin, (req, res) => {
  const { date, startTime, endTime, staff, totalSlots } = req.body;
  if (!date || !startTime || !endTime || !staff || !totalSlots || totalSlots <= 0) {
    return res.status(400).json({ error: 'Invalid schedule data' });
  }
  const selectedDate = new Date(date);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  if (selectedDate < today) return res.status(400).json({ error: 'Past date not allowed' });

  const db = readDb();
  const id = ++db.counters.scheduleId;
  const newSchedule = {
    id, date, startTime, endTime, time: `${startTime} - ${endTime}`,
    staff, totalSlots, bookedSlots: 0
  };
  db.schedules.push(newSchedule);

  const nid = ++db.counters.notificationId;
  db.notifications.push({
    id: nid, for: 'donor:*',
    message: `New donation schedule available for ${date} at ${startTime} - ${endTime}`,
    time: new Date().toISOString(), read: false
  });

  writeDb(db);
  res.status(201).json(newSchedule);
});

app.put('/api/schedules/:id', authMiddleware, isAdmin, (req, res) => {
  const id = parseInt(req.params.id);
  const { date, startTime, endTime, staff, totalSlots } = req.body;
  const db = readDb();
  const s = db.schedules.find(x => x.id === id);
  if (!s) return res.status(404).json({ error: 'Not found' });
  if (totalSlots < s.bookedSlots) return res.status(400).json({ error: 'Slots < bookedSlots' });

  s.date = date; s.startTime = startTime; s.endTime = endTime; s.time = `${startTime} - ${endTime}`;
  s.staff = staff; s.totalSlots = totalSlots;

  const affected = db.appointments.filter(a => a.scheduleId === id);
  affected.forEach(a => {
    const nid = ++db.counters.notificationId;
    db.notifications.push({
      id: nid, for: `donor:${a.donorUsername}`,
      message: `Your appointment schedule was updated to ${date} at ${s.time}`,
      time: new Date().toISOString(), read: false
    });
  });
  writeDb(db);
  res.json(s);
});

app.delete('/api/schedules/:id', authMiddleware, isAdmin, (req, res) => {
  const id = parseInt(req.params.id);
  const db = readDb();
  const s = db.schedules.find(x => x.id === id);
  if (!s) return res.status(404).json({ error: 'Not found' });

  const affected = db.appointments.filter(a => a.scheduleId === id);
  affected.forEach(a => {
    const nid = ++db.counters.notificationId;
    db.notifications.push({
      id: nid, for: `donor:${a.donorUsername}`,
      message: 'Your appointment has been cancelled due to schedule deletion. Please book a new appointment.',
      time: new Date().toISOString(), read: false
    });
  });

  db.deleted.schedules.push({ ...s, deletedAt: new Date().toISOString() });
  db.schedules = db.schedules.filter(x => x.id !== id);
  db.appointments = db.appointments.filter(a => a.scheduleId !== id);
  writeDb(db);
  res.json({ ok: true });
});

// ---------- APPOINTMENTS ----------
app.get('/api/appointments', authMiddleware, (req, res) => {
  const db = readDb();
  if (req.user.type === 'admin') return res.json(db.appointments);
  return res.json(db.appointments.filter(a => a.donorUsername === req.user.username));
});

app.post('/api/appointments', authMiddleware, (req, res) => {
  const {
    scheduleId, donorName, donorAge, donorGender, donorStatus,
    donorAddress, donorContact, donorEmail, medicalHistory,
    hasDonatedBefore, previousDonations, lastDonationDate,
    donorBloodType, numBags, emergencyName, emergencyContact
  } = req.body;

  if (!scheduleId || !donorName || !donorAge || !donorGender || !donorStatus ||
      !donorAddress || !donorContact || !donorEmail || !donorBloodType ||
      !numBags || !emergencyName || !emergencyContact) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  const db = readDb();
  const schedule = db.schedules.find(s => s.id === scheduleId);
  if (!schedule) return res.status(404).json({ error: 'Schedule not found' });
  if (schedule.bookedSlots >= schedule.totalSlots) return res.status(409).json({ error: 'Schedule fully booked' });

  let donationWarning = null;
  if (hasDonatedBefore === 'yes' && lastDonationDate) {
    const days = Math.floor((Date.now() - new Date(lastDonationDate).getTime()) / (1000 * 60 * 60 * 24));
    if (days < 90) donationWarning = `Last donation ${days} days ago; recommended interval is 90+ days.`;
  }

  const id = ++db.counters.appointmentId;
  const apt = {
    id, scheduleId,
    donorUsername: req.user.username,
    donorName, donorAge, donorGender, donorStatus,
    donorAddress, donorContact, donorEmail, medicalHistory: medicalHistory || '',
    hasDonatedBefore, previousDonations: previousDonations || 0, lastDonationDate: lastDonationDate || null,
    donorBloodType, numBags,
    emergencyName, emergencyContact,
    status: 'pending',
    createdAt: new Date().toISOString(),
    donationWarning
  };

  db.appointments.push(apt);
  schedule.bookedSlots += 1;

  const nid = ++db.counters.notificationId;
  db.notifications.push({
    id: nid, for: 'admin',
    message: `New appointment request: ${donorName} for ${schedule.date} ${schedule.time}`,
    time: new Date().toISOString(), read: false
  });

  writeDb(db);
  res.status(201).json(apt);
});

app.put('/api/appointments/:id/status', authMiddleware, isAdmin, (req, res) => {
  const id = parseInt(req.params.id);
  const { status } = req.body;
  const db = readDb();
  const a = db.appointments.find(x => x.id === id);
  if (!a) return res.status(404).json({ error: 'Not found' });
  a.status = status;

  const nid = ++db.counters.notificationId;
  db.notifications.push({
    id: nid, for: `donor:${a.donorUsername}`,
    message: `Your appointment is now ${status}`,
    time: new Date().toISOString(), read: false
  });

  writeDb(db);
  res.json(a);
});

app.delete('/api/appointments/:id', authMiddleware, (req, res) => {
  const id = parseInt(req.params.id);
  const db = readDb();
  const a = db.appointments.find(x => x.id === id);
  if (!a) return res.status(404).json({ error: 'Not found' });

  if (req.user.type !== 'admin' && a.donorUsername !== req.user.username) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const schedule = db.schedules.find(s => s.id === a.scheduleId);
  if (schedule && schedule.bookedSlots > 0) schedule.bookedSlots -= 1;

  db.deleted.appointments.push({ ...a, deletedAt: new Date().toISOString() });
  db.appointments = db.appointments.filter(x => x.id !== id);

  writeDb(db);
  res.json({ ok: true });
});

// ---------- NOTIFICATIONS ----------
app.get('/api/notifications', authMiddleware, (req, res) => {
  const db = readDb();
  const forKey = req.user.type === 'admin' ? 'admin' : `donor:${req.user.username}`;
  const globalKey = 'donor:*';
  const items = db.notifications.filter(n => n.for === forKey || (req.user.type === 'donor' && n.for === globalKey));
  res.json(items);
});

app.put('/api/notifications/:id/read', authMiddleware, (req, res) => {
  const id = parseInt(req.params.id);
  const db = readDb();
  const n = db.notifications.find(x => x.id === id);
  if (!n) return res.status(404).json({ error: 'Not found' });
  n.read = true;
  writeDb(db);
  res.json(n);
});

// ---------- MESSAGES ----------
app.get('/api/messages/threads', authMiddleware, (req, res) => {
  const db = readDb();
  if (req.user.type === 'admin') {
    const donors = db.users.filter(u => u.type === 'donor').map(u => u.username);
    const threads = donors.map(u => {
      const thread = db.messages.filter(m => (m.from === u && m.to === 'admin') || (m.from === 'admin' && m.to === u));
      return {
        user: u,
        lastMessage: thread[thread.length - 1] || null,
        unreadCount: thread.filter(m => m.to === 'admin' && !m.read).length
      };
    });
    return res.json(threads);
  } else {
    const thread = db.messages.filter(m => (m.from === req.user.username && m.to === 'admin') ||
                                           (m.from === 'admin' && m.to === req.user.username));
    const unreadCount = thread.filter(m => m.to === req.user.username && !m.read).length;
    res.json({ thread, unreadCount });
  }
});

app.post('/api/messages/send', authMiddleware, (req, res) => {
  const { to, text } = req.body;
  if (!to || !text) return res.status(400).json({ error: 'to and text required' });

  const db = readDb();
  const id = ++db.counters.messageId;
  const msg = {
    id, from: req.user.type === 'admin' ? 'admin' : req.user.username,
    to, text, time: new Date().toISOString(), read: false
  };
  db.messages.push(msg);
  writeDb(db);
  res.status(201).json(msg);
});

app.put('/api/messages/:id/read', authMiddleware, (req, res) => {
  const id = parseInt(req.params.id);
  const db = readDb();
  const m = db.messages.find(x => x.id === id);
  if (!m) return res.status(404).json({ error: 'Not found' });
  if (m.to !== (req.user.type === 'admin' ? 'admin' : req.user.username)) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  m.read = true;
  writeDb(db);
  res.json(m);
});

// ---------- TRASH ----------
app.get('/api/trash', authMiddleware, isAdmin, (req, res) => {
  const db = readDb();
  res.json(db.deleted);
});

app.post('/api/trash/restore', authMiddleware, isAdmin, (req, res) => {
  const { type, id } = req.body;
  const db = readDb();
  if (!db.deleted[type]) return res.status(400).json({ error: 'Invalid type' });
  const itemIdx = db.deleted[type].findIndex(x => x.id === id);
  if (itemIdx === -1) return res.status(404).json({ error: 'Not found in trash' });

  const item = db.deleted[type][itemIdx];
  if (type === 'schedules') db.schedules.push(item);
  else if (type === 'appointments') db.appointments.push(item);
  else if (type === 'donors') db.users.push(item);

  db.deleted[type].splice(itemIdx, 1);
  writeDb(db);
  res.json({ ok: true });
});

// ---------- START ----------
ensureDb();
app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
