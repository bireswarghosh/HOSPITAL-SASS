import fs from 'node:fs';

const BASE_URL = 'http://127.0.0.1:3000';
const collection = JSON.parse(fs.readFileSync('Appstromed_Booking_App.postman_collection.json', 'utf8'));

const vars = {};
for (const v of collection.variable || []) {
  vars[v.key] = v.value;
}
vars.baseUrl = BASE_URL;

let cookieJar = [];

function replaceVars(str) {
  if (typeof str !== 'string') return str;
  return str.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] !== undefined ? String(vars[k]) : '');
}

async function run() {
  const results = [];
  let passed = 0;
  let failed = 0;

  for (const folder of collection.item) {
    for (const item of folder.item) {
      // Simulate Pre-request script
      for (const ev of (item.event || [])) {
        if (ev.listen === 'prerequest' && ev.script?.exec) {
          const ts = Date.now().toString();
          vars.randomPhone = '98' + ts.slice(-8);
          vars.randomEmail = 'user.' + ts + '@example.com';
        }
      }

      const req = item.request;
      const method = req.method;
      let url = replaceVars(req.url.raw);
      const headers = {};
      for (const h of (req.header || [])) {
        if (h.disabled) continue;
        headers[h.key] = replaceVars(h.value);
      }

      if (cookieJar.length > 0) {
        headers['Cookie'] = cookieJar.join('; ');
      }

      let body = undefined;
      if (req.body) {
        if (req.body.mode === 'raw') {
          body = replaceVars(req.body.raw);
        } else if (req.body.mode === 'formdata') {
          const fd = new FormData();
          for (const f of req.body.formdata) {
            fd.append(f.key, replaceVars(f.value));
          }
          body = fd;
          delete headers['Content-Type'];
        }
      }

      try {
        const res = await fetch(url, { method, headers, body });

        // Capture Set-Cookie into cookieJar
        const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
        for (const sc of setCookies) {
          const pair = sc.split(';')[0];
          const [name] = pair.split('=');
          cookieJar = cookieJar.filter(c => !c.startsWith(name + '='));
          cookieJar.push(pair);
        }

        const text = await res.text();
        let json = null;
        try { json = JSON.parse(text); } catch {}

        // Simulate Test script variable extraction
        if (json) {
          if (url.includes('/patient-auth/signin') || url.includes('/patient-auth/signup')) {
            if (json.token) vars.token = json.token;
            if (json.refresh_token) vars.refreshToken = json.refresh_token;
          }
          if (url.endsWith('/api/ambulances') && method === 'POST') {
            if (json.ambulance?.id) vars.createdAmbulanceId = json.ambulance.id;
            else if (json.id) vars.createdAmbulanceId = json.id;
          }
          if (url.endsWith('/api/pickup-requests') && method === 'POST') {
            if (json.pickupRequest?.id) vars.createdPickupId = json.pickupRequest.id;
            else if (json.id) vars.createdPickupId = json.id;
          }
          if (url.includes('/api/pickup-requests') && method === 'GET' && json.pickupRequests?.length) {
            vars.createdPickupId = json.pickupRequests[0].id;
          }
          if (url.endsWith('/api/nursing') && method === 'POST') {
            if (json.category?.id) vars.createdNursingId = json.category.id;
            else if (json.id) vars.createdNursingId = json.id;
          }
          if (url.endsWith('/api/nursing/packages') && method === 'POST') {
            if (json.package?.id) vars.nursingPackageId = json.package.id;
            else if (json.packageId) vars.nursingPackageId = json.packageId;
            else if (json.id) vars.nursingPackageId = json.id;
          }
          if (url.includes('/api/nursing/packages') && method === 'GET' && json.packages?.length) {
            vars.nursingPackageId = json.packages[0].id;
          }
          if (url.endsWith('/api/nursing-bookings') && method === 'POST') {
            if (json.booking?.id) vars.createdNursingBookingId = json.booking.id;
            else if (json.bookingId) vars.createdNursingBookingId = json.bookingId;
            else if (json.id) vars.createdNursingBookingId = json.id;
          }
          if (url.endsWith('/api/medicine-reminders') && method === 'POST') {
            if (json.reminder?.id) vars.createdReminderId = json.reminder.id;
            else if (json.id) vars.createdReminderId = json.id;
          }
          if (url.endsWith('/api/health-packages') && method === 'POST' && json.packageId) {
            vars.createdPackageId = json.packageId;
          }
          if (url.endsWith('/api/prescription-deliveries') && method === 'POST') {
            if (json.delivery?.id) vars.createdDeliveryId = json.delivery.id;
            else if (json.id) vars.createdDeliveryId = json.id;
          }
          if (url.includes('/api/prescription-deliveries') && method === 'GET' && json.deliveries?.length) {
            vars.createdDeliveryId = json.deliveries[0].id;
          }
          if (url.endsWith('/api/generic-medicines') && method === 'POST' && json.data?.id) {
            vars.createdMedicineId = json.data.id;
          }
        }

        const ok = res.status >= 200 && res.status < 300;
        if (ok) passed++; else failed++;

        results.push({
          folder: folder.name,
          name: item.name,
          method,
          url: url.replace(BASE_URL, ''),
          status: res.status,
          ok,
          responsePreview: text.slice(0, 180)
        });
      } catch (err) {
        failed++;
        results.push({
          folder: folder.name,
          name: item.name,
          method,
          url: url.replace(BASE_URL, ''),
          status: 'ERR',
          ok: false,
          responsePreview: err.message
        });
      }
    }
  }

  console.log(`\n=== POSTMAN COLLECTION RUN SUMMARY ===`);
  console.log(`Total: ${passed + failed} | Passed: ${passed} | Failed: ${failed}\n`);
  for (const r of results) {
    const icon = r.ok ? '✅' : '❌';
    console.log(`${icon} [${r.status}] ${r.method} ${r.url} (${r.name})`);
    if (!r.ok) {
      console.log(`   ↳ ${r.responsePreview}`);
    }
  }

  fs.writeFileSync('scripts/postman-run-report.json', JSON.stringify({ total: passed + failed, passed, failed, results }, null, 2));
}

run();
