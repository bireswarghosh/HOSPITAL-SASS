export interface Festival {
  name: string
  date: string
  month: number
  day: number
}

export const indianFestivals: Festival[] = [
  { name: 'New Year', date: '01-01', month: 0, day: 1 },
  { name: 'Republic Day', date: '26-01', month: 0, day: 26 },
  { name: 'Maha Shivaratri', date: '18-02', month: 1, day: 18 },
  { name: 'Holi', date: '14-03', month: 2, day: 14 },
  { name: 'Good Friday', date: '18-04', month: 3, day: 18 },
  { name: 'Ambedkar Jayanti', date: '14-04', month: 3, day: 14 },
  { name: 'May Day', date: '01-05', month: 4, day: 1 },
  { name: 'Independence Day', date: '15-08', month: 7, day: 15 },
  { name: 'Ganesh Chaturthi', date: '27-08', month: 7, day: 27 },
  { name: 'Gandhi Jayanti', date: '02-10', month: 9, day: 2 },
  { name: 'Dussehra', date: '02-10', month: 9, day: 2 },
  { name: 'Diwali', date: '20-10', month: 9, day: 20 },
  { name: 'Christmas', date: '25-12', month: 11, day: 25 },
]

export default indianFestivals
