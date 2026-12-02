import fs from 'node:fs';
import path from 'node:path';

const targetDirs = [
  'src/app/api/ambulances',
  'src/app/api/pickup-requests',
  'src/app/api/booking-patients',
  'src/app/api/nursing',
  'src/app/api/nursing-bookings',
  'src/app/api/medicine-reminders',
  'src/app/api/health-packages',
  'src/app/api/prescription-deliveries',
  'src/app/api/appointments',
  'src/app/api/generic-medicines',
  'src/app/api/blood-availability',
  'src/app/api/video-providers',
  'src/app/api/whatsapp-settings',
  'src/app/api/v1/booking-dashboard',
  'src/app/api/v1/notifications',
  'src/app/api/v1/diagnostic-bookings',
  'src/app/api/v1/patient',
  'src/app/api/v1/patient-auth'
];

function scanDir(dir) {
  let files = [];
  if (!fs.existsSync(dir)) return files;
  const list = fs.readdirSync(dir, { withFileTypes: true });
  for (const item of list) {
    const full = path.join(dir, item.name);
    if (item.isDirectory()) {
      files = files.concat(scanDir(full));
    } else if (item.name === 'route.ts') {
      files.push(full);
    }
  }
  return files;
}

const allRouteFiles = targetDirs.flatMap(d => scanDir(d));

console.log(`Found ${allRouteFiles.length} route files across booking app modules.`);

const results = [];

for (const file of allRouteFiles) {
  const content = fs.readFileSync(file, 'utf8');
  const relPath = file.replace(/\\/g, '/').replace('src/app', '');
  const urlPath = relPath.replace('/route.ts', '');
  
  const methods = [];
  if (/export\s+async\s+function\s+GET/i.test(content)) methods.push('GET');
  if (/export\s+async\s+function\s+POST/i.test(content)) methods.push('POST');
  if (/export\s+async\s+function\s+PUT/i.test(content)) methods.push('PUT');
  if (/export\s+async\s+function\s+PATCH/i.test(content)) methods.push('PATCH');
  if (/export\s+async\s+function\s+DELETE/i.test(content)) methods.push('DELETE');

  results.push({
    file,
    url: urlPath,
    methods
  });
}

console.log(JSON.stringify(results, null, 2));
