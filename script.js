/* ---------- STORAGE ---------- */
let users = {};
let schedules = [];
let appointments = [];
let notifications = { admin: [], donor: [] };
let messages = [];
let deletedItems = { schedules: [], appointments: [], donors: [] };

let currentUser = null;
let selectedScheduleId = null;
let editingScheduleId = null;
let currentChatUser = null;
let currentAptId = null;
let isEligible = false;

/* ---------- UTIL ---------- */
function qs(id) { return document.getElementById(id); }

function formatDate(dateString) {
  const date = new Date(dateString);
  if (isNaN(date)) return dateString;
  return date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}

function formatDateTime(date) {
  return new Date(date).toLocaleString('en-US', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function escapeHtml(text) {
  if (!text) return '';
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

/* ---------- LOCAL STORAGE ---------- */
function saveToLocalStorage() {
  try {
    localStorage.setItem('bloodDonationData', JSON.stringify({
      users, schedules, appointments, notifications, messages, deletedItems
    }));
  } catch (e) {
    console.error('Error saving data:', e);
  }
}

function loadFromLocalStorage() {
  try {
    const data = localStorage.getItem('bloodDonationData');
    if (!data) return false;
    const parsed = JSON.parse(data);
    users = parsed.users || {};
    schedules = parsed.schedules || [];
    appointments = parsed.appointments || [];
    notifications = parsed.notifications || { admin: [], donor: [] };
    messages = parsed.messages || [];
    deletedItems = parsed.deletedItems || { schedules: [], appointments: [], donors: [] };
    return true;
  } catch (e) {
    console.error('Error loading data:', e);
    return false;
  }
}

/* ---------- INIT ---------- */
function ensureInitialData() {
  loadFromLocalStorage();

  if (!users['admin']) {
    users['admin'] = {
      username: 'admin',
      password: 'admin123',
      type: 'admin',
      fullname: 'Administrator',
      email: 'admin@rhukatipunan.gov.ph',
      contact: '',
      gender: 'Male'
    };
  }

  if (!notifications.admin) notifications.admin = [];
  if (!notifications.donor) notifications.donor = [];
  if (!messages) messages = [];
  if (!deletedItems.schedules) deletedItems.schedules = [];
  if (!deletedItems.appointments) deletedItems.appointments = [];
  if (!deletedItems.donors) deletedItems.donors = [];

  saveToLocalStorage();
}

/* ---------- AUTH ---------- */
function showSignupForm() { qs('signupModal').classList.add('active'); }
function closeSignupForm() {
  qs('signupModal').classList.remove('active');
  ['signupUsername','signupPassword','signupConfirmPassword','signupName','signupEmail','signupContact','signupGender'].forEach(id=>{
    const el = qs(id); if (el) el.value = '';
  });
}

function createAccount() {
  const username = (qs('signupUsername').value || '').trim();
  const password = (qs('signupPassword').value || '').trim();
  const confirmPassword = (qs('signupConfirmPassword').value || '').trim();
  const fullname = (qs('signupName').value || '').trim();
  const email = (qs('signupEmail').value || '').trim();
  const contact = (qs('signupContact').value || '').trim();
  const gender = qs('signupGender').value;

  if (!username || !password || !confirmPassword || !fullname || !email || !contact || !gender) { alert('Please fill in all required fields'); return; }
  if (password !== confirmPassword) { alert('Passwords do not match'); return; }
  if (password.length < 6) { alert('Password must be at least 6 characters long'); return; }
  if (users[username]) { alert('Username already exists'); return; }
  if (!/^09\d{9}$/.test(contact)) { alert('Please enter a valid Philippine mobile number (09XXXXXXXXX)'); return; }

  const newUser = {
    username, password, type: 'donor',
    fullname, email, contact, gender,
    donationHistory: [],
    previousDonations: 0,
    registeredAt: new Date().toISOString()
  };

  users[username] = newUser;
  currentUser = { ...newUser };
  saveToLocalStorage();

  notifications.admin.push({
    message: `New donor registered: ${fullname} (${username})`,
    time: new Date().toISOString(),
    read: false
  });
  saveToLocalStorage();

  closeSignupForm();
  qs('loginPage').style.display = 'none';
  qs('donorUsername').textContent = currentUser.fullname;
  qs('donorDashboard').classList.add('active');

  loadDonorDashboard();
  updateProfileInfo();
  updateDonorNotifications();
  alert('Account created successfully! Welcome, ' + currentUser.fullname + '!');
}

function login() {
  const username = (qs('username').value || '').trim();
  const password = (qs('password').value || '').trim();
  const userType = qs('userType').value;

  if (!username || !password) { alert('Please enter username and password'); return; }

  if (users[username] && users[username].password === password && users[username].type === userType) {
    currentUser = { ...users[username] };
    qs('loginPage').style.display = 'none';

    if (userType === 'admin') {
      qs('adminUsername').textContent = currentUser.username;
      qs('adminDashboard').classList.add('active');
      loadAdminDashboard();
      updateProfileInfo();
    } else {
      qs('donorUsername').textContent = currentUser.fullname;
      qs('donorDashboard').classList.add('active');
      loadDonorDashboard();
      updateProfileInfo();
      updateDonorNotifications();
    }
  } else {
    alert('Invalid username or password');
  }
}

function logout() {
  currentUser = null;
  isEligible = false;
  currentChatUser = null;

  qs('adminDashboard').classList.remove('active');
  qs('donorDashboard').classList.remove('active');

  document.querySelectorAll('.profile-dropdown, .notification-dropdown').forEach(d => d.classList.remove('active'));

  qs('loginPage').style.display = 'flex';
  qs('username').value = '';
  qs('password').value = '';
  qs('userType').value = 'donor';
}

function showForgotPassword() { qs('forgotPasswordModal').classList.add('active'); }
function closeForgotPassword() {
  qs('forgotPasswordModal').classList.remove('active');
  qs('resetUsername').value = '';
  qs('resetEmail').value = '';
}
function resetPassword() {
  const username = (qs('resetUsername').value || '').trim();
  const email = (qs('resetEmail').value || '').trim();

  if (!username || !email) { alert('Please fill in all fields'); return; }
  if (users[username] && users[username].email === email) {
    alert('Password reset instructions have been sent to your email (simulated).');
  } else {
    alert('No account found with that username and email.');
  }
  closeForgotPassword();
}

/* ---------- PROFILE ---------- */
function toggleProfile(userType, evt) {
  evt?.stopPropagation();
  const dropdownId = userType === 'admin' ? 'adminProfileDropdown' : 'donorProfileDropdown';
  const dropdown = qs(dropdownId);
  const notifDropdown = qs(userType === 'admin' ? 'adminNotificationDropdown' : 'donorNotificationDropdown');
  if (notifDropdown) notifDropdown.classList.remove('active');
  if (dropdown) dropdown.classList.toggle('active');
}

function updateProfileInfo() {
  if (!currentUser) return;

  if (currentUser.type === 'admin') {
    qs('adminProfileUsername').textContent = currentUser.username;
    qs('adminProfileEmail').textContent = currentUser.email || 'admin@rhukatipunan.gov.ph';
  } else {
    qs('donorProfileName').textContent = currentUser.fullname;
    qs('donorProfileUsername').textContent = currentUser.username;
    qs('donorProfileEmail').textContent = currentUser.email;
    qs('donorProfileContact').textContent = currentUser.contact;

    const completed = appointments.filter(a => a.donorUsername === currentUser.username && a.status === 'completed').length;
    const totalDonations = (currentUser.previousDonations || 0) + completed;
    qs('donorProfileDonations').textContent = totalDonations;
  }
}

/* ---------- ADMIN DASHBOARD ---------- */
function loadAdminDashboard() {
  loadSchedulesList();
  loadAppointmentsList();
  loadDonorsList();
  loadTrashBin();
  updateAdminNotifications();
  updateMessageNotifications();
}

function switchTab(tab) {
  const buttons = document.querySelectorAll('#adminDashboard .tab-btn');
  const contents = document.querySelectorAll('#adminDashboard .tab-content');
  buttons.forEach(btn => btn.classList.remove('active'));
  contents.forEach(content => content.classList.remove('active'));
  const caller = event?.currentTarget;
  if (caller) caller.classList.add('active');
  qs(tab + 'Tab')?.classList.add('active');
}

/* Schedules CRUD */
function createSchedule() {
  const date = qs('scheduleDate').value;
  const startTime = qs('scheduleStartTime').value;
  const endTime = qs('scheduleEndTime').value;
  const staff = (qs('scheduleStaff').value || '').trim();
  const slots = parseInt(qs('scheduleSlots').value);

  if (!date || !startTime || !endTime || !staff || isNaN(slots) || slots <= 0) {
    alert('Please fill in all fields correctly');
    return;
  }

  const selectedDate = new Date(date);
  const today = new Date();
  today.setHours(0,0,0,0);
  if (selectedDate < today) { alert('Cannot create schedule for past dates'); return; }

  const newSchedule = {
    id: schedules.length ? Math.max(...schedules.map(s => s.id)) + 1 : 1,
    date,
    startTime,
    endTime,
    time: `${startTime} - ${endTime}`,
    staff,
    totalSlots: slots,
    bookedSlots: 0
  };

  schedules.push(newSchedule);
  saveToLocalStorage();

  ['scheduleDate','scheduleStartTime','scheduleEndTime','scheduleStaff'].forEach(id => qs(id).value = '');
  qs('scheduleSlots').value = '10';

  alert('Schedule created successfully!');
  loadSchedulesList();
  notifyAllDonors(`New donation schedule available for ${formatDate(date)} at ${startTime} - ${endTime}`);
}

function loadSchedulesList() {
  const container = qs('schedulesList');
  if (!container) return;

  if (schedules.length === 0) {
    container.innerHTML = '<p style="text-align:center;color:#7f8c8d;padding:20px;">No schedules available. Create your first schedule above.</p>';
    return;
  }

  let html = '<div style="overflow-x: auto;"><table><thead><tr><th>Date</th><th>Time</th><th>Staff</th><th>Slots</th><th>Status</th><th>Actions</th></tr></thead><tbody>';
  schedules.forEach(schedule => {
    const available = schedule.totalSlots - schedule.bookedSlots;
    const status = available > 0 ? `<span class="badge badge-success">${available} Available</span>` : `<span class="badge badge-danger">Fully Booked</span>`;
    html += `
      <tr>
        <td>${formatDate(schedule.date)}</td>
        <td>${escapeHtml(schedule.time)}</td>
        <td><i class="fas fa-user-nurse"></i> ${escapeHtml(schedule.staff)}</td>
        <td>${schedule.bookedSlots}/${schedule.totalSlots}</td>
        <td>${status}</td>
        <td class="action-buttons">
          <button onclick="editSchedule(${schedule.id})" class="btn-sm btn-warning"><i class="fas fa-edit"></i> Edit</button>
          <button onclick="deleteSchedule(${schedule.id})" class="btn-sm btn-danger"><i class="fas fa-trash"></i> Delete</button>
        </td>
      </tr>`;
  });
  html += '</tbody></table></div>';
  container.innerHTML = html;
}

function editSchedule(id) {
  const schedule = schedules.find(s => s.id === id);
  if (!schedule) return;
  editingScheduleId = id;
  qs('editScheduleDate').value = schedule.date;
  qs('editScheduleStartTime').value = schedule.startTime || schedule.time.split(' - ')[0] || '';
  qs('editScheduleEndTime').value = schedule.endTime || schedule.time.split(' - ')[1] || '';
  qs('editScheduleStaff').value = schedule.staff;
  qs('editScheduleSlots').value = schedule.totalSlots;
  qs('editScheduleModal').classList.add('active');
}

function closeEditScheduleModal() {
  qs('editScheduleModal').classList.remove('active');
  editingScheduleId = null;
}

function updateSchedule() {
  if (!editingScheduleId) return;
  const schedule = schedules.find(s => s.id === editingScheduleId);
  if (!schedule) return;

  const newDate = qs('editScheduleDate').value;
  const newStartTime = qs('editScheduleStartTime').value;
  const newEndTime = qs('editScheduleEndTime').value;
  const newStaff = (qs('editScheduleStaff').value || '').trim();
  const newSlots = parseInt(qs('editScheduleSlots').value);

  if (!newDate || !newStartTime || !newEndTime || !newStaff || isNaN(newSlots) || newSlots < schedule.bookedSlots) {
    alert('Invalid schedule data or slots cannot be less than already booked appointments');
    return;
  }

  schedule.date = newDate;
  schedule.startTime = newStartTime;
  schedule.endTime = newEndTime;
  schedule.time = `${newStartTime} - ${newEndTime}`;
  schedule.staff = newStaff;
  schedule.totalSlots = newSlots;
  saveToLocalStorage();

  const affected = appointments.filter(a => a.scheduleId === editingScheduleId);
  affected.forEach(a => notifyDonor(a.donorUsername, `Your appointment schedule has been updated. New date: ${formatDate(schedule.date)} at ${schedule.time}`));

  closeEditScheduleModal();
  loadSchedulesList();
  loadAppointmentsList();
  alert('Schedule updated successfully!');
}

function deleteSchedule(id) {
  const schedule = schedules.find(s => s.id === id);
  if (!schedule) return;

  if (schedule.bookedSlots > 0) {
    if (!confirm(`This schedule has ${schedule.bookedSlots} booked appointments. Deleting will cancel these appointments. Continue?`)) {
      return;
    }
    const affected = appointments.filter(a => a.scheduleId === id);
    affected.forEach(a => notifyDonor(a.donorUsername, 'Your appointment has been cancelled due to schedule deletion. Please book a new appointment.'));
  }

  if (!confirm('Are you sure you want to delete this schedule?')) return;

  deletedItems.schedules.push({ ...schedule, deletedAt: new Date().toISOString() });
  schedules = schedules.filter(s => s.id !== id);
  appointments = appointments.filter(a => a.scheduleId !== id);
  saveToLocalStorage();

  loadSchedulesList();
  loadAppointmentsList();
  loadTrashBin();
  alert('Schedule moved to trash bin!');
}

/* Appointments (Admin view) */
function loadAppointmentsList() {
  const pendingContainer = qs('pendingAppointmentsList');
  const allContainer = qs('allAppointmentsList');
  if (!pendingContainer || !allContainer) return;

  const renderCard = (a) => `
    <div class="schedule-card">
      <div class="schedule-date"><i class="fas fa-calendar"></i> ${formatDate(a.createdAt)}</div>
      <div class="schedule-time"><i class="fas fa-clock"></i> ${escapeHtml(a.donorName)} (${a.donorBloodType || 'Unknown'})</div>
      <div class="schedule-staff"><i class="fas fa-user"></i> ${escapeHtml(a.donorUsername)}</div>
      <div class="schedule-slots">
        <span class="badge ${a.status==='pending'?'badge-warning':a.status==='approved'?'badge-info':a.status==='completed'?'badge-success':'badge-danger'}">${a.status}</span>
        ${currentUser?.type==='admin' ? `
          <div class="action-buttons">
            <button class="btn-sm btn-info" onclick="setAppointmentStatus(${a.id}, 'approved')"><i class="fas fa-check"></i> Approve</button>
            <button class="btn-sm btn-success" onclick="setAppointmentStatus(${a.id}, 'completed')"><i class="fas fa-check-double"></i> Complete</button>
            <button class="btn-sm btn-danger" onclick="setAppointmentStatus(${a.id}, 'cancelled')"><i class="fas fa-times-circle"></i> Cancel</button>
          </div>` : ''
        }
      </div>
    </div>`;

  const pending = appointments.filter(a => a.status === 'pending');
  pendingContainer.innerHTML = pending.length
    ? pending.map(renderCard).join('')
    : '<p style="text-align:center;color:#7f8c8d;padding:20px;">No pending appointments.</p>';

  allContainer.innerHTML = appointments.length
    ? appointments.map(renderCard).join('')
    : '<p style="text-align:center;color:#7f8c8d;padding:20px;">No appointments yet.</p>';
}

function setAppointmentStatus(id, status) {
  const a = appointments.find(x => x.id === id);
  if (!a) return;
  a.status = status;
  saveToLocalStorage();
  notifyDonor(a.donorUsername, `Your appointment is now ${status}`);
  loadAppointmentsList();
}

/* Donors list */
function loadDonorsList() {
  const container = qs('donorsList');
  if (!container) return;
  const donors = Object.values(users).filter(u => u.type === 'donor');

  qs('registeredDonorsCount').textContent = donors.length;
  const activeDonors = new Set(appointments.filter(a => a.status === 'completed').map(a => a.donorUsername));
  qs('completedDonorsCount').textContent = activeDonors.size;

  container.innerHTML = donors.length ? `
    <div style="overflow-x:auto;">
      <table>
        <thead><tr><th>Name</th><th>Username</th><th>Email</th><th>Contact</th><th>Actions</th></tr></thead>
        <tbody>
          ${donors.map(d => `
            <tr>
              <td>${escapeHtml(d.fullname)}</td>
              <td>${escapeHtml(d.username)}</td>
              <td>${escapeHtml(d.email)}</td>
              <td>${escapeHtml(d.contact)}</td>
              <td class="action-buttons">
                <button class="btn-sm btn-info" onclick="openChat('${d.username}')"><i class="fas fa-comments"></i> Message</button>
                <button class="btn-sm btn-danger" onclick="deleteDonor('${d.username}')"><i class="fas fa-user-times"></i> Delete</button>
              </td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>` : '<p style="text-align:center;color:#7f8c8d;padding:20px;">No donors found.</p>';
}

function deleteDonor(username) {
  if (!confirm(`Delete donor ${username}?`)) return;
  const donor = users[username];
  if (!donor) return;
  deletedItems.donors.push({ ...donor, deletedAt: new Date().toISOString() });
  delete users[username];
  appointments = appointments.filter(a => a.donorUsername !== username);
  saveToLocalStorage();
  loadDonorsList();
  loadAppointmentsList();
  loadTrashBin();
}

/* Trash bin */
function loadTrashBin() {
  const ds = qs('deletedSchedulesList');
  const da = qs('deletedAppointmentsList');
  const dd = qs('deletedDonorsList');
  if (!ds || !da || !dd) return;

  ds.innerHTML = deletedItems.schedules.length ? deletedItems.schedules.map(s => `
    <div class="trash-item">
      <div class="trash-item-info">
        <strong>${formatDate(s.date)} ${escapeHtml(s.time)}</strong>
        <span>Staff: ${escapeHtml(s.staff)} • Deleted: ${formatDateTime(s.deletedAt)}</span>
      </div>
      <div class="trash-item-actions">
        <button class="btn-sm btn-success" onclick="restoreTrash('schedules', ${s.id})"><i class="fas fa-trash-restore"></i> Restore</button>
      </div>
    </div>`).join('') : '<div class="empty-state"><i class="fas fa-trash"></i><p>No deleted schedules.</p></div>';

  da.innerHTML = deletedItems.appointments.length ? deletedItems.appointments.map(a => `
    <div class="trash-item">
      <div class="trash-item-info">
        <strong>${escapeHtml(a.donorName)} (${escapeHtml(a.donorUsername)})</strong>
        <span>Deleted: ${formatDateTime(a.deletedAt)}</span>
      </div>
      <div class="trash-item-actions">
        <button class="btn-sm btn-success" onclick="restoreTrash('appointments', ${a.id})"><i class="fas fa-trash-restore"></i> Restore</button>
      </div>
    </div>`).join('') : '<div class="empty-state"><i class="fas fa-trash"></i><p>No deleted appointments.</p></div>';

  dd.innerHTML = deletedItems.donors.length ? deletedItems.donors.map(d => `
    <div class="trash-item">
      <div class="trash-item-info">
        <strong>${escapeHtml(d.fullname)} (${escapeHtml(d.username)})</strong>
        <span>Deleted: ${formatDateTime(d.deletedAt)}</span>
      </div>
      <div class="trash-item-actions">
        <button class="btn-sm btn-success" onclick="restoreTrash('donors', '${d.username}')"><i class="fas fa-trash-restore"></i> Restore</button>
      </div>
    </div>`).join('') : '<div class="empty-state"><i class="fas fa-trash"></i><p>No deleted donors.</p></div>';
}

function restoreTrash(type, idOrUsername) {
  if (type === 'schedules') {
    const idx = deletedItems.schedules.findIndex(s => s.id === idOrUsername);
    if (idx > -1) {
      schedules.push(deletedItems.schedules[idx]);
      deletedItems.schedules.splice(idx, 1);
    }
  } else if (type === 'appointments') {
    const idx = deletedItems.appointments.findIndex(a => a.id === idOrUsername);
    if (idx > -1) {
      appointments.push(deletedItems.appointments[idx]);
      deletedItems.appointments.splice(idx, 1);
    }
  } else if (type === 'donors') {
    const idx = deletedItems.donors.findIndex(d => d.username === idOrUsername);
    if (idx > -1) {
      const donor = deletedItems.donors[idx];
      users[donor.username] = donor;
      deletedItems.donors.splice(idx, 1);
    }
  }
  saveToLocalStorage();
  loadTrashBin();
  loadDonorsList();
  loadSchedulesList();
  loadAppointmentsList();
}

/* ---------- DONOR DASHBOARD ---------- */
function switchDonorTab(tab) {
  const buttons = document.querySelectorAll('#donorDashboard .tab-btn');
  const contents = document.querySelectorAll('#donorDashboard .tab-content');
  buttons.forEach(b => b.classList.remove('active'));
  contents.forEach(c => c.classList.remove('active'));
  const caller = event?.currentTarget;
  if (caller) caller.classList.add('active');
  qs(tab + 'Tab')?.classList.add('active');
}

function loadDonorDashboard() {
  loadDonorSchedules();
  loadDonorAppointments();
}

function loadDonorSchedules() {
  const container = qs('donorSchedulesList');
  if (!container) return;

  container.innerHTML = schedules.length ? schedules.map(s => `
    <div class="schedule-card ${s.bookedSlots >= s.totalSlots ? 'full' : ''}" onclick="${s.bookedSlots>=s.totalSlots?'':'openBooking('+s.id+')'}">
      <div class="schedule-date"><i class="fas fa-calendar"></i> ${formatDate(s.date)}</div>
      <div class="schedule-time"><i class="fas fa-clock"></i> ${escapeHtml(s.time)}</div>
      <div class="schedule-staff"><i class="fas fa-user-nurse"></i> ${escapeHtml(s.staff)}</div>
      <div class="schedule-slots">
        <span>${s.bookedSlots}/${s.totalSlots} booked</span>
        <button class="btn-sm btn-primary" ${s.bookedSlots>=s.totalSlots?'disabled':''} onclick="event.stopPropagation(); openBooking(${s.id});"><i class="fas fa-calendar-plus"></i> Book</button>
      </div>
    </div>`).join('') : '<p style="text-align:center;color:#7f8c8d;padding:20px;">No available schedules.</p>';
}

function openBooking(scheduleId) {
  selectedScheduleId = scheduleId;
  qs('bookingModal').classList.add('active');
}
function closeBookingModal() {
  qs('bookingModal').classList.remove('active');
  selectedScheduleId = null;
}

function toggleDonationFields() {
  const val = qs('hasDonatedBefore').value;
  qs('previousDonationFields').style.display = val === 'yes' ? 'block' : 'none';
}

function checkLastDonationDate() {
  const lastDate = qs('lastDonationDate').value;
  const warnEl = qs('donationWarning');
  if (!lastDate) { warnEl.style.display = 'none'; return; }
  const days = Math.floor((Date.now() - new Date(lastDate).getTime()) / (1000 * 60 * 60 * 24));
  warnEl.style.display = 'block';
  if (days < 90) {
    warnEl.textContent = `Last donation ${days} days ago; recommended interval is 90+ days.`;
    warnEl.style.background = '#fff3cd';
    warnEl.style.color = '#856404';
  } else {
    warnEl.textContent = `Last donation ${days} days ago.`;
    warnEl.style.background = '#d4edda';
    warnEl.style.color = '#155724';
  }
}

/* Eligibility modal (optional UI hook) */
function closeEligibilityModal() { qs('eligibilityModal')?.classList.remove('active'); }
function checkEligibility() {
  const checks = [
    'age18','weight50','healthyCheck','noInfection','noChronicIllness','normalBP','noAnemia','noSeizures',
    'noRecentTattoo','noRecentSurgery','noRecentVaccine','noRecentTravel','noAntibiotics','noAlcohol','hadMeal','noSmoking','noDrugs'
  ];
  isEligible = checks.every(id => qs(id)?.checked);

  const femaleSection = qs('femaleOnlySection');
  const gender = qs('donorGender')?.value || qs('signupGender')?.value;
  if (gender === 'Female') {
    if (femaleSection) femaleSection.style.display = 'block';
    isEligible = isEligible && qs('notPregnant')?.checked && qs('notMenstruating')?.checked && qs('noRecentPregnancy')?.checked;
  } else {
    if (femaleSection) femaleSection.style.display = 'none';
  }

  const el = qs('eligibilityResult');
  if (el) {
    el.innerHTML = `
      <div class="eligibility-result ${isEligible ? 'eligible':'not-eligible'}">
        <i class="fas ${isEligible ? 'fa-check-circle':'fa-times-circle'}"></i>
        <div>${isEligible ? 'You appear eligible to donate.' : 'You may not be eligible right now.'}</div>
        <p>Please confirm with health staff during screening.</p>
      </div>`;
  }
}

/* Booking */
function submitBooking() {
  if (!selectedScheduleId) { alert('No schedule selected'); return; }
  const required = ['donorName','donorAge','donorGender','donorStatus','donorAddress','donorContact','donorEmail','donorBloodType','numBags','emergencyName','emergencyContact'];
  for (const id of required) { if (!qs(id).value) { alert('Please fill all required fields'); return; } }

  const schedule = schedules.find(s => s.id === selectedScheduleId);
  if (!schedule) { alert('Schedule not found'); return; }
  if (schedule.bookedSlots >= schedule.totalSlots) { alert('Schedule fully booked'); return; }

  const hasDonatedBefore = qs('hasDonatedBefore').value || 'no';
  const previousDonations = parseInt(qs('previousDonations').value || '0');
  const lastDonationDate = qs('lastDonationDate').value || null;

  const id = appointments.length ? Math.max(...appointments.map(a => a.id)) + 1 : 1;
  const apt = {
    id,
    scheduleId: selectedScheduleId,
    donorUsername: currentUser.username,
    donorName: qs('donorName').value,
    donorAge: parseInt(qs('donorAge').value),
    donorGender: qs('donorGender').value,
    donorStatus: qs('donorStatus').value,
    donorAddress: qs('donorAddress').value,
    donorContact: qs('donorContact').value,
    donorEmail: qs('donorEmail').value,
    medicalHistory: qs('medicalHistory').value || '',
    hasDonatedBefore, previousDonations, lastDonationDate,
    donorBloodType: qs('donorBloodType').value,
    numBags: parseInt(qs('numBags').value),
    emergencyName: qs('emergencyName').value,
    emergencyContact: qs('emergencyContact').value,
    status: 'pending',
    createdAt: new Date().toISOString()
  };

  appointments.push(apt);
  schedule.bookedSlots += 1;
  saveToLocalStorage();

  notifications.admin.push({
    message: `New appointment request: ${apt.donorName} for ${formatDate(schedule.date)} ${schedule.time}`,
    time: new Date().toISOString(),
    read: false
  });
  saveToLocalStorage();

  alert('Appointment submitted! Status: ' + apt.status);
  closeBookingModal();
  loadDonorAppointments();
  loadDonorSchedules();
}

/* Donor appointments */
function loadDonorAppointments() {
  const container = qs('donorAppointmentsList');
  if (!container) return;
  const mine = appointments.filter(a => a.donorUsername === currentUser?.username);
  container.innerHTML = mine.length ? `
    <div style="overflow-x:auto;">
      <table>
        <thead><tr><th>Created</th><th>Details</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>
          ${mine.map(a => `
            <tr>
              <td>${formatDateTime(a.createdAt)}</td>
              <td>${escapeHtml(a.donorName)} • ${escapeHtml(a.donorBloodType || 'N/A')}</td>
              <td><span class="badge ${a.status==='pending'?'badge-warning':a.status==='approved'?'badge-info':a.status==='completed'?'badge-success':'badge-danger'}">${a.status}</span></td>
              <td class="action-buttons">
                <button class="btn-sm btn-info" onclick="openReschedule(${a.id})" ${a.status!=='pending'?'disabled':''}><i class="fas fa-calendar-alt"></i> Reschedule</button>
                <button class="btn-sm btn-danger" onclick="cancelAppointment(${a.id})" ${a.status!=='pending'?'disabled':''}><i class="fas fa-times"></i> Cancel</button>
              </td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>` : '<p style="text-align:center;color:#7f8c8d;padding:20px;">No appointments yet.</p>';
}

function cancelAppointment(id) {
  const idx = appointments.findIndex(a => a.id === id);
  if (idx === -1) return;
  const a = appointments[idx];
  const schedule = schedules.find(s => s.id === a.scheduleId);
  if (schedule && schedule.bookedSlots > 0) schedule.bookedSlots -= 1;

  deletedItems.appointments.push({ ...a, deletedAt: new Date().toISOString() });
  appointments.splice(idx, 1);
  saveToLocalStorage();

  loadDonorAppointments();
  loadDonorSchedules();
}

/* Reschedule */
function openReschedule(aptId) {
  currentAptId = aptId;
  qs('rescheduleModal').classList.add('active');
  const list = qs('rescheduleSchedulesList');
  list.innerHTML = schedules.map(s => `
    <div class="schedule-card ${s.bookedSlots >= s.totalSlots ? 'full':''}">
      <div class="schedule-date"><i class="fas fa-calendar"></i> ${formatDate(s.date)}</div>
      <div class="schedule-time"><i class="fas fa-clock"></i> ${escapeHtml(s.time)}</div>
      <div class="schedule-staff"><i class="fas fa-user-nurse"></i> ${escapeHtml(s.staff)}</div>
      <div class="schedule-slots">
        <span>${s.bookedSlots}/${s.totalSlots} booked</span>
        <button class="btn-sm btn-primary" ${s.bookedSlots>=s.totalSlots?'disabled':''} onclick="rescheduleTo(${aptId}, ${s.id})"><i class="fas fa-check"></i> Choose</button>
      </div>
    </div>`).join('');
}
function closeRescheduleModal() { qs('rescheduleModal').classList.remove('active'); }

function rescheduleTo(aptId, scheduleId) {
  const idx = appointments.findIndex(a => a.id === aptId);
  const schedule = schedules.find(s => s.id === scheduleId);
  if (idx === -1 || !schedule) return;
  if (schedule.bookedSlots >= schedule.totalSlots) { alert('Selected schedule full'); return; }

  const a = appointments[idx];
  const oldSchedule = schedules.find(s => s.id === a.scheduleId);
  if (oldSchedule && oldSchedule.bookedSlots > 0) oldSchedule.bookedSlots -= 1;

  a.scheduleId = scheduleId;
  schedule.bookedSlots += 1;
  saveToLocalStorage();

  alert('Rescheduled successfully.');
  closeRescheduleModal();
  loadDonorAppointments();
  loadDonorSchedules();
}

/* ---------- NOTIFICATIONS ---------- */
function toggleNotifications(evt) {
  evt?.stopPropagation();
  const dd = qs('adminNotificationDropdown');
  dd?.classList.toggle('active');
  renderAdminNotifications();
}
function toggleDonorNotifications(evt) {
  evt?.stopPropagation();
  const dd = qs('donorNotificationDropdown');
  dd?.classList.toggle('active');
  renderDonorNotifications();
}

function renderAdminNotifications() {
  const dd = qs('adminNotificationDropdown');
  if (!dd) return;
  const items = notifications.admin || [];
  dd.innerHTML = `
    <div class="notification-header">Notifications</div>
    ${items.length ? items.map(n => `
      <div class="notification-item ${n.read ? '' : 'unread'}" onclick="markAdminNotificationRead(${notifications.admin.indexOf(n)})">
        ${escapeHtml(n.message)}
        <div class="notification-time">${formatDateTime(n.time)}</div>
      </div>`).join('') : '<div class="notification-item">No notifications</div>'}
  `;
  const count = qs('adminNotificationCount');
  if (count) count.textContent = items.filter(n => !n.read).length;
}

function renderDonorNotifications() {
  const dd = qs('donorNotificationDropdown');
  if (!dd || !currentUser) return;
  const items = notifications.donor.filter(n => n.user === currentUser.username) || [];
  dd.innerHTML = `
    <div class="notification-header">Notifications</div>
    ${items.length ? items.map(n => `
      <div class="notification-item ${n.read ? '' : 'unread'}" onclick="markDonorNotificationRead(${notifications.donor.indexOf(n)})">
        ${escapeHtml(n.message)}
        <div class="notification-time">${formatDateTime(n.time)}</div>
      </div>`).join('') : '<div class="notification-item">No notifications</div>'}
  `;
  const count = qs('donorNotificationCount');
  if (count) count.textContent = items.filter(n => !n.read).length;
}

function updateAdminNotifications() { renderAdminNotifications(); }
function updateDonorNotifications() { renderDonorNotifications(); }

function markAdminNotificationRead(idx) {
  if (notifications.admin[idx]) notifications.admin[idx].read = true;
  saveToLocalStorage();
  renderAdminNotifications();
}
function markDonorNotificationRead(idx) {
  if (notifications.donor[idx]) notifications.donor[idx].read = true;
  saveToLocalStorage();
  renderDonorNotifications();
}

function notifyDonor(username, message) {
  notifications.donor.push({ user: username, message, time: new Date().toISOString(), read: false });
  saveToLocalStorage();
}
function notifyAllDonors(message) {
  const donors = Object.values(users).filter(u => u.type === 'donor');
  donors.forEach(d => notifyDonor(d.username, message));
}

/* ---------- MESSAGING ---------- */
function toggleMessaging() { openMessages(); }
function openMessages() { qs('messagingModal').classList.add('active'); renderMessagesList(); }
function closeMessaging() { qs('messagingModal').classList.remove('active'); }

function renderMessagesList() {
  const list = qs('messagesList');
  if (!list) return;

  if (currentUser?.type === 'admin') {
    const donors = Object.values(users).filter(u => u.type === 'donor');
    list.innerHTML = donors.length ? donors.map(u => {
      const thread = messages.filter(m => (m.from === u.username && m.to === 'admin') || (m.from === 'admin' && m.to === u.username));
      const last = thread[thread.length - 1];
      const unread = thread.filter(m => m.to === 'admin' && !m.read).length;
      return `
        <div class="message-user-item" onclick="openChat('${u.username}')">
          <div class="message-user-avatar">${escapeHtml(u.fullname[0] || 'D')}</div>
          <div class="message-user-info">
            <strong>${escapeHtml(u.fullname)} (${escapeHtml(u.username)})</strong>
            <p class="last-message">${last ? escapeHtml(last.text) : 'No messages yet.'}</p>
          </div>
          ${unread ? `<span class="unread-badge">${unread}</span>` : ''}
        </div>`;
    }).join('') : '<div class="empty-state"><i class="fas fa-comments"></i><p>No donor threads yet.</p></div>';
  } else {
    const thread = messages.filter(m => (m.from === currentUser.username && m.to === 'admin') || (m.from === 'admin' && m.to === currentUser.username));
    list.innerHTML = thread.length ? thread.map(renderMessageBubble).join('') : '<div class="empty-state"><i class="fas fa-comments"></i><p>No messages yet. Start the conversation!</p></div>';
  }
}

function openChat(username) {
  currentChatUser = username;
  qs('chatHeader').innerHTML = `<i class="fas fa-user-circle"></i> Chat with ${escapeHtml(username)}`;
  qs('chatModal').classList.add('active');
  renderChat();
}

function renderChat() {
  const container = qs('chatMessages');
  if (!container) return;
  const threadWith = currentUser?.type === 'admin' ? currentChatUser : 'admin';
  const myName = currentUser?.type === 'admin' ? 'admin' : currentUser.username;
  const peerName = threadWith;
  const thread = messages.filter(m => (m.from === myName && m.to === peerName) || (m.from === peerName && m.to === myName));
  container.innerHTML = thread.map(renderMessageBubble).join('');
}

function renderMessageBubble(m) {
  const me = currentUser?.type === 'admin' ? 'admin' : currentUser?.username;
  const isMine = m.from === me;
  return `
    <div class="chat-message ${isMine ? 'mine':'theirs'}">
      <div class="message-bubble">
        ${escapeHtml(m.text)}
        <span class="message-time">${formatDateTime(m.time)}</span>
      </div>
      <button class="delete-msg" onclick="deleteMessage(${m.id})">Delete</button>
    </div>`;
}

function sendMessage() {
  const input = qs('messageInput');
  const text = (input?.value || '').trim();
  if (!text) return;
  const from = currentUser?.type === 'admin' ? 'admin' : currentUser.username;
  const to = currentUser?.type === 'admin' ? currentChatUser : 'admin';
  if (!to) { alert('Select a chat first'); return; }

  const id = messages.length ? Math.max(...messages.map(m => m.id || 0)) + 1 : 1;
  messages.push({ id, from, to, text, time: new Date().toISOString(), read: false });
  saveToLocalStorage();

  if (input) input.value = '';
  renderChat();
  renderMessagesList();
  updateMessageNotifications();
}

function deleteMessage(id) {
  messages = messages.filter(m => m.id !== id);
  saveToLocalStorage();
  renderChat();
  renderMessagesList();
  updateMessageNotifications();
}

function closeChat() {
  qs('chatModal').classList.remove('active');
  currentChatUser = null;
}

function updateMessageNotifications() {
  if (currentUser?.type === 'admin') {
    const unread = messages.filter(m => m.to === 'admin' && !m.read).length;
    const badge = qs('adminMessageCount');
    if (badge) {
      badge.textContent = unread;
      badge.style.display = unread ? 'inline-block' : 'none';
    }
  } else {
    const unread = messages.filter(m => m.to === currentUser?.username && !m.read).length;
    const badge = qs('donorMessageCount');
    if (badge) {
      badge.textContent = unread;
      badge.style.display = unread ? 'inline-block' : 'none';
    }
  }
}

/* ---------- MISC ---------- */
function closeViewScheduleModal() { qs('viewScheduleModal')?.classList.remove('active'); }
function closeCredentialsModal() { qs('viewCredentialsModal')?.classList.remove('active'); }
function shareApp() { alert('Share this app by sending your index.html, style.css, and script.js files!'); }

/* ---------- STARTUP ---------- */
ensureInitialData();
