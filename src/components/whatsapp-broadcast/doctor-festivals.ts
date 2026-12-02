/**
 * Indian festival / observance calendar for the Doctor Broadcast hub.
 *
 * Direct port of the legacy Vite `src/utils/indianFestivals.js`: fixed annual
 * observances that exist in every year plus the movable religious festivals
 * looked up per year (2025-2028, later years fall back to the 2026 pattern with
 * the year swapped in — same behaviour as the legacy helper). Categories use the
 * legacy casing (`Festival` / `Health` / `National` / `Holiday`) because the
 * calendar filter pills and the festival card badges key off them.
 */

export interface DoctorFestival {
  id: string;
  title: string;
  date: string;
  category: "Festival" | "Health" | "National" | "Holiday";
  religion: string;
  banner: string;
  emoji: string;
}

interface MovableEntry {
  title: string;
  date: string;
  category: DoctorFestival["category"];
  religion: string;
  banner: string;
}

const MOVABLE_FESTIVALS_MAP: Record<number, MovableEntry[]> = {
  2025: [
    { title: 'Saraswati Puja', date: '2025-02-02', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1567157577867-05ccb1388e66?w=1000' },
    { title: 'Maha Shivratri', date: '2025-02-26', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1543353071-873f17a7a088?w=1000' },
    { title: 'Holi & Dol Yatra', date: '2025-03-14', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?w=1000' },
    { title: 'Eid-ul-Fitr', date: '2025-03-31', category: 'Festival', religion: 'Muslim', banner: 'https://images.unsplash.com/photo-1564769625905-50e93615e769?w=1000' },
    { title: 'Good Friday', date: '2025-04-18', category: 'Festival', religion: 'Christian', banner: 'https://images.unsplash.com/photo-1512389142860-9c449e58a543?w=1000' },
    { title: 'Easter Sunday', date: '2025-04-20', category: 'Festival', religion: 'Christian', banner: 'https://images.unsplash.com/photo-1512389142860-9c449e58a543?w=1000' },
    { title: 'Eid-ul-Adha (Bakrid)', date: '2025-06-07', category: 'Festival', religion: 'Muslim', banner: 'https://images.unsplash.com/photo-1564769625905-50e93615e769?w=1000' },
    { title: 'Muharram', date: '2025-07-06', category: 'Festival', religion: 'Muslim', banner: 'https://images.unsplash.com/photo-1564769625905-50e93615e769?w=1000' },
    { title: 'Raksha Bandhan', date: '2025-08-09', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1543353071-873f17a7a088?w=1000' },
    { title: 'Janmashtami', date: '2025-08-16', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1567157577867-05ccb1388e66?w=1000' },
    { title: 'Ganesh Chaturthi', date: '2025-08-27', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1567157577867-05ccb1388e66?w=1000' },
    { title: 'Mahalaya', date: '2025-09-21', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1601662528567-526cd06f6582?w=1000' },
    { title: 'Durga Puja (Maha Sasthi)', date: '2025-09-28', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1567157577867-05ccb1388e66?w=1000' },
    { title: 'Durga Puja (Maha Saptami)', date: '2025-09-29', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1567157577867-05ccb1388e66?w=1000' },
    { title: 'Durga Puja (Maha Ashtami)', date: '2025-09-30', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1567157577867-05ccb1388e66?w=1000' },
    { title: 'Durga Puja (Maha Navami)', date: '2025-10-01', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1567157577867-05ccb1388e66?w=1000' },
    { title: 'Vijaya Dashami / Dussehra', date: '2025-10-02', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1543353071-873f17a7a088?w=1000' },
    { title: 'Kali Puja', date: '2025-10-20', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?w=1000' },
    { title: 'Diwali & Dhanteras', date: '2025-10-21', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?w=1000' },
    { title: 'Bhai Dooj', date: '2025-10-23', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1543353071-873f17a7a088?w=1000' },
    { title: 'Chhath Puja', date: '2025-10-27', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1508672019048-805b876b67e2?w=1000' },
  ],
  2026: [
    { title: 'Saraswati Puja', date: '2026-02-02', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1567157577867-05ccb1388e66?w=1000' },
    { title: 'Maha Shivratri', date: '2026-02-15', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1543353071-873f17a7a088?w=1000' },
    { title: 'Holi & Dol Yatra', date: '2026-03-04', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?w=1000' },
    { title: 'Eid-ul-Fitr', date: '2026-03-20', category: 'Festival', religion: 'Muslim', banner: 'https://images.unsplash.com/photo-1564769625905-50e93615e769?w=1000' },
    { title: 'Good Friday', date: '2026-04-03', category: 'Festival', religion: 'Christian', banner: 'https://images.unsplash.com/photo-1512389142860-9c449e58a543?w=1000' },
    { title: 'Easter Sunday', date: '2026-04-05', category: 'Festival', religion: 'Christian', banner: 'https://images.unsplash.com/photo-1512389142860-9c449e58a543?w=1000' },
    { title: 'Eid-ul-Adha (Bakrid)', date: '2026-05-27', category: 'Festival', religion: 'Muslim', banner: 'https://images.unsplash.com/photo-1564769625905-50e93615e769?w=1000' },
    { title: 'Muharram', date: '2026-06-26', category: 'Festival', religion: 'Muslim', banner: 'https://images.unsplash.com/photo-1564769625905-50e93615e769?w=1000' },
    { title: 'Raksha Bandhan', date: '2026-08-28', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1543353071-873f17a7a088?w=1000' },
    { title: 'Janmashtami', date: '2026-09-04', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1567157577867-05ccb1388e66?w=1000' },
    { title: 'Ganesh Chaturthi', date: '2026-09-14', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1567157577867-05ccb1388e66?w=1000' },
    { title: 'Mahalaya', date: '2026-10-10', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1601662528567-526cd06f6582?w=1000' },
    { title: 'Durga Puja (Maha Sasthi)', date: '2026-10-16', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1567157577867-05ccb1388e66?w=1000' },
    { title: 'Durga Puja (Maha Saptami)', date: '2026-10-17', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1567157577867-05ccb1388e66?w=1000' },
    { title: 'Durga Puja (Maha Ashtami)', date: '2026-10-18', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1567157577867-05ccb1388e66?w=1000' },
    { title: 'Durga Puja (Maha Navami)', date: '2026-10-19', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1567157577867-05ccb1388e66?w=1000' },
    { title: 'Vijaya Dashami / Dussehra', date: '2026-10-20', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1543353071-873f17a7a088?w=1000' },
    { title: 'Kali Puja', date: '2026-11-08', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?w=1000' },
    { title: 'Diwali & Dhanteras', date: '2026-11-09', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?w=1000' },
    { title: 'Bhai Dooj', date: '2026-11-11', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1543353071-873f17a7a088?w=1000' },
    { title: 'Chhath Puja', date: '2026-11-15', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1508672019048-805b876b67e2?w=1000' },
  ],
  2027: [
    { title: 'Saraswati Puja', date: '2027-02-11', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1567157577867-05ccb1388e66?w=1000' },
    { title: 'Maha Shivratri', date: '2027-03-06', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1543353071-873f17a7a088?w=1000' },
    { title: 'Holi & Dol Yatra', date: '2027-03-23', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?w=1000' },
    { title: 'Eid-ul-Fitr', date: '2027-03-10', category: 'Festival', religion: 'Muslim', banner: 'https://images.unsplash.com/photo-1564769625905-50e93615e769?w=1000' },
    { title: 'Good Friday', date: '2027-03-26', category: 'Festival', religion: 'Christian', banner: 'https://images.unsplash.com/photo-1512389142860-9c449e58a543?w=1000' },
    { title: 'Easter Sunday', date: '2027-03-28', category: 'Festival', religion: 'Christian', banner: 'https://images.unsplash.com/photo-1512389142860-9c449e58a543?w=1000' },
    { title: 'Eid-ul-Adha (Bakrid)', date: '2027-05-17', category: 'Festival', religion: 'Muslim', banner: 'https://images.unsplash.com/photo-1564769625905-50e93615e769?w=1000' },
    { title: 'Muharram', date: '2027-06-16', category: 'Festival', religion: 'Muslim', banner: 'https://images.unsplash.com/photo-1564769625905-50e93615e769?w=1000' },
    { title: 'Raksha Bandhan', date: '2027-08-17', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1543353071-873f17a7a088?w=1000' },
    { title: 'Janmashtami', date: '2027-08-25', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1567157577867-05ccb1388e66?w=1000' },
    { title: 'Ganesh Chaturthi', date: '2027-09-04', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1567157577867-05ccb1388e66?w=1000' },
    { title: 'Mahalaya', date: '2027-09-29', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1601662528567-526cd06f6582?w=1000' },
    { title: 'Durga Puja (Maha Sasthi)', date: '2027-10-05', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1567157577867-05ccb1388e66?w=1000' },
    { title: 'Durga Puja (Maha Saptami)', date: '2027-10-06', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1567157577867-05ccb1388e66?w=1000' },
    { title: 'Durga Puja (Maha Ashtami)', date: '2027-10-07', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1567157577867-05ccb1388e66?w=1000' },
    { title: 'Durga Puja (Maha Navami)', date: '2027-10-08', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1567157577867-05ccb1388e66?w=1000' },
    { title: 'Vijaya Dashami / Dussehra', date: '2027-10-09', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1543353071-873f17a7a088?w=1000' },
    { title: 'Kali Puja', date: '2027-10-28', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?w=1000' },
    { title: 'Diwali & Dhanteras', date: '2027-10-29', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?w=1000' },
    { title: 'Bhai Dooj', date: '2027-10-31', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1543353071-873f17a7a088?w=1000' },
    { title: 'Chhath Puja', date: '2027-11-04', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1508672019048-805b876b67e2?w=1000' },
  ],
  2028: [
    { title: 'Saraswati Puja', date: '2028-01-31', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1567157577867-05ccb1388e66?w=1000' },
    { title: 'Maha Shivratri', date: '2028-02-23', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1543353071-873f17a7a088?w=1000' },
    { title: 'Holi & Dol Yatra', date: '2028-03-11', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?w=1000' },
    { title: 'Eid-ul-Fitr', date: '2028-02-27', category: 'Festival', religion: 'Muslim', banner: 'https://images.unsplash.com/photo-1564769625905-50e93615e769?w=1000' },
    { title: 'Good Friday', date: '2028-04-14', category: 'Festival', religion: 'Christian', banner: 'https://images.unsplash.com/photo-1512389142860-9c449e58a543?w=1000' },
    { title: 'Easter Sunday', date: '2028-04-16', category: 'Festival', religion: 'Christian', banner: 'https://images.unsplash.com/photo-1512389142860-9c449e58a543?w=1000' },
    { title: 'Eid-ul-Adha (Bakrid)', date: '2028-05-05', category: 'Festival', religion: 'Muslim', banner: 'https://images.unsplash.com/photo-1564769625905-50e93615e769?w=1000' },
    { title: 'Muharram', date: '2028-06-04', category: 'Festival', religion: 'Muslim', banner: 'https://images.unsplash.com/photo-1564769625905-50e93615e769?w=1000' },
    { title: 'Raksha Bandhan', date: '2028-08-05', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1543353071-873f17a7a088?w=1000' },
    { title: 'Janmashtami', date: '2028-08-13', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1567157577867-05ccb1388e66?w=1000' },
    { title: 'Ganesh Chaturthi', date: '2028-08-24', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1567157577867-05ccb1388e66?w=1000' },
    { title: 'Mahalaya', date: '2028-10-18', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1601662528567-526cd06f6582?w=1000' },
    { title: 'Durga Puja (Maha Sasthi)', date: '2028-10-24', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1567157577867-05ccb1388e66?w=1000' },
    { title: 'Durga Puja (Maha Saptami)', date: '2028-10-25', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1567157577867-05ccb1388e66?w=1000' },
    { title: 'Durga Puja (Maha Ashtami)', date: '2028-10-26', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1567157577867-05ccb1388e66?w=1000' },
    { title: 'Durga Puja (Maha Navami)', date: '2028-10-27', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1567157577867-05ccb1388e66?w=1000' },
    { title: 'Vijaya Dashami / Dussehra', date: '2028-10-28', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1543353071-873f17a7a088?w=1000' },
    { title: 'Kali Puja', date: '2028-11-16', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?w=1000' },
    { title: 'Diwali & Dhanteras', date: '2028-11-17', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?w=1000' },
    { title: 'Bhai Dooj', date: '2028-11-19', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1543353071-873f17a7a088?w=1000' },
    { title: 'Chhath Puja', date: '2028-11-23', category: 'Festival', religion: 'Hindu', banner: 'https://images.unsplash.com/photo-1508672019048-805b876b67e2?w=1000' },
  ],
};

interface FixedEntry {
  title: string;
  month: number;
  day: number;
  category: DoctorFestival["category"];
  religion: string;
  banner: string;
}

const FIXED_ANNUAL_OBSERVANCES: FixedEntry[] = [
  { title: 'New Year Day', month: 1, day: 1, category: 'Holiday', religion: 'All', banner: 'https://images.unsplash.com/photo-1467810563316-b5476525c0f9?w=1000' },
  { title: 'Netaji Subhas Chandra Bose Jayanti', month: 1, day: 23, category: 'National', religion: 'All', banner: 'https://images.unsplash.com/photo-1532375810709-75b1da00537c?w=1000' },
  { title: 'Republic Day', month: 1, day: 26, category: 'National', religion: 'All', banner: 'https://images.unsplash.com/photo-1597058712635-3182d1eacc1e?w=1000' },
  { title: 'World Cancer Day', month: 2, day: 4, category: 'Health', religion: 'All', banner: 'https://images.unsplash.com/photo-1584515979956-d9f6e5d09982?w=1000' },
  { title: 'International Women Day', month: 3, day: 8, category: 'National', religion: 'All', banner: 'https://images.unsplash.com/photo-1579684385127-1ef15d508118?w=1000' },
  { title: 'World Health Day', month: 4, day: 7, category: 'Health', religion: 'All', banner: 'https://images.unsplash.com/photo-1584515979956-d9f6e5d09982?w=1000' },
  { title: 'Dr. B. R. Ambedkar Jayanti', month: 4, day: 14, category: 'National', religion: 'All', banner: 'https://images.unsplash.com/photo-1532375810709-75b1da00537c?w=1000' },
  { title: 'Poila Baisakh (Bengali New Year)', month: 4, day: 15, category: 'Festival', religion: 'Bengali', banner: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?w=1000' },
  { title: 'May Day (Workers Day)', month: 5, day: 1, category: 'National', religion: 'All', banner: 'https://images.unsplash.com/photo-1532375810709-75b1da00537c?w=1000' },
  { title: 'Rabindra Jayanti', month: 5, day: 9, category: 'Festival', religion: 'Bengali', banner: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?w=1000' },
  { title: 'International Nurses Day', month: 5, day: 12, category: 'Health', religion: 'All', banner: 'https://images.unsplash.com/photo-1584515979956-d9f6e5d09982?w=1000' },
  { title: 'World Environment Day', month: 6, day: 5, category: 'National', religion: 'All', banner: 'https://images.unsplash.com/photo-1508672019048-805b876b67e2?w=1000' },
  { title: 'World Blood Donor Day', month: 6, day: 14, category: 'Health', religion: 'All', banner: 'https://images.unsplash.com/photo-1584515979956-d9f6e5d09982?w=1000' },
  { title: 'International Yoga Day', month: 6, day: 21, category: 'Health', religion: 'All', banner: 'https://images.unsplash.com/photo-1508672019048-805b876b67e2?w=1000' },
  { title: 'National Doctors Day', month: 7, day: 1, category: 'Health', religion: 'All', banner: 'https://images.unsplash.com/photo-1629909613654-28e377c37b09?w=1000' },
  { title: 'Independence Day', month: 8, day: 15, category: 'National', religion: 'All', banner: 'https://images.unsplash.com/photo-1532375810709-75b1da00537c?w=1000' },
  { title: 'Teachers Day', month: 9, day: 5, category: 'National', religion: 'All', banner: 'https://images.unsplash.com/photo-1532375810709-75b1da00537c?w=1000' },
  { title: 'World Heart Day', month: 9, day: 29, category: 'Health', religion: 'All', banner: 'https://images.unsplash.com/photo-1579684385127-1ef15d508118?w=1000' },
  { title: 'Gandhi Jayanti', month: 10, day: 2, category: 'National', religion: 'All', banner: 'https://images.unsplash.com/photo-1532375810709-75b1da00537c?w=1000' },
  { title: 'World Mental Health Day', month: 10, day: 10, category: 'Health', religion: 'All', banner: 'https://images.unsplash.com/photo-1584515979956-d9f6e5d09982?w=1000' },
  { title: 'World Diabetes Day & Children Day', month: 11, day: 14, category: 'Health', religion: 'All', banner: 'https://images.unsplash.com/photo-1584515979956-d9f6e5d09982?w=1000' },
  { title: 'World AIDS Day', month: 12, day: 1, category: 'Health', religion: 'All', banner: 'https://images.unsplash.com/photo-1584515979956-d9f6e5d09982?w=1000' },
  { title: 'Christmas Day', month: 12, day: 25, category: 'Festival', religion: 'Christian', banner: 'https://images.unsplash.com/photo-1512389142860-9c449e58a543?w=1000' },
  { title: 'New Year Eve', month: 12, day: 31, category: 'Holiday', religion: 'All', banner: 'https://images.unsplash.com/photo-1467810563316-b5476525c0f9?w=1000' },
];

/** Emoji per title so calendar chips and cards stay lightweight. */
const FESTIVAL_EMOJI: Record<string, string> = {
  'National Doctors Day': '🩺',
  'International Nurses Day': '👩‍⚕️',
  'World Health Day': '🩺',
  'World Cancer Day': '🎗️',
  'World Heart Day': '❤️',
  'World Blood Donor Day': '🩸',
  'International Yoga Day': '🧘',
  'World Mental Health Day': '🧠',
  'World Diabetes Day & Children Day': '🩸',
  'World AIDS Day': '🎗️',
  'Republic Day': '🇮🇳',
  'Independence Day': '🇮🇳',
  'Gandhi Jayanti': '🕊️',
  'New Year Day': '🎆',
  'New Year Eve': '🎆',
  'Christmas Day': '🎄',
  'Dr. B. R. Ambedkar Jayanti': '⚖️',
  'Teachers Day': '🎓',
  'Poila Baisakh (Bengali New Year)': '🌺',
  'Rabindra Jayanti': '🎵',
  'May Day (Workers Day)': '🛠️',
  'Netaji Subhas Chandra Bose Jayanti': '🇮🇳',
  'International Women Day': '👩',
  'World Environment Day': '🌍',
};

function emojiFor(title: string): string {
  if (FESTIVAL_EMOJI[title]) return FESTIVAL_EMOJI[title];
  if (title.includes('Doctor')) return '🩺';
  if (title.includes('Durga')) return '🪔';
  if (title.includes('Diwali')) return '🪔';
  if (title.includes('Eid')) return '🌙';
  if (title.includes('Holi')) return '🎨';
  if (title.includes('Christmas')) return '🎄';
  if (title.includes('Puja') || title.includes('Jayanti')) return '🕉️';
  if (title.includes('Raksha')) return '🎁';
  if (title.includes('Janmashtami')) return '🦚';
  if (title.includes('Ganesh')) return '🐘';
  if (title.includes('Good Friday') || title.includes('Easter')) return '✝️';
  if (title.includes('Chhath')) return '🌊';
  return '📅';
}

const slug = (title: string) => title.toLowerCase().replace(/[^a-z0-9]/g, '_');

/**
 * All festivals & observances for a given year, chronologically sorted.
 * Beyond the 2025-2028 lookup the movable list is cloned from 2026 with the
 * year swapped in — exactly what the legacy helper does.
 */
export function getFestivalsForYear(year: number): DoctorFestival[] {
  const currentYear = Number(year) || new Date().getFullYear();

  const fixedEvents: DoctorFestival[] = FIXED_ANNUAL_OBSERVANCES.map((f) => ({
    id: `fixed_${slug(f.title)}_${currentYear}`,
    title: f.title,
    date: `${currentYear}-${String(f.month).padStart(2, '0')}-${String(f.day).padStart(2, '0')}`,
    category: f.category,
    religion: f.religion,
    banner: f.banner,
    emoji: emojiFor(f.title),
  }));

  const movable = MOVABLE_FESTIVALS_MAP[currentYear] ?? (
    MOVABLE_FESTIVALS_MAP[2026] || []
  ).map((m) => {
    const [, month, day] = m.date.split('-');
    return { ...m, date: `${currentYear}-${month}-${day}` };
  });

  const movableEvents: DoctorFestival[] = movable.map((m) => ({
    id: `movable_${slug(m.title)}_${currentYear}`,
    title: m.title,
    date: m.date,
    category: m.category,
    religion: m.religion,
    banner: m.banner,
    emoji: emojiFor(m.title),
  }));

  return [...fixedEvents, ...movableEvents].sort((a, b) => a.date.localeCompare(b.date));
}

/** The four legacy deck/calendar filter categories. */
export const FESTIVAL_CATEGORIES = ["All", "Festival", "Health", "National", "Holiday"] as const;
