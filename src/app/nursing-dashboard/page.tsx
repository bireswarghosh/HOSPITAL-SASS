'use client'
import React, { useEffect, useState } from 'react'
import axios from 'axios'

export default function NursingDashboardPage() {
  const [staff, setStaff] = useState<any[]>([])
  const [loading, setLoading] = useState(false)

  const fetchStaff = async () => {
    try {
      setLoading(true)
      const res = await axios.get('/api/v1/nursing/staff')
      setStaff(res.data.data || [])
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchStaff()
  }, [])

  return (
    <div className="container mx-auto p-4">
      <h1 className="text-2xl font-bold mb-4">Nursing Dashboard</h1>
      {loading ? <p>Loading...</p> : (
        <table className="min-w-full border">
          <thead>
            <tr className="bg-gray-100">
              <th className="border px-4 py-2">Nurse</th>
              <th className="border px-4 py-2">Phone</th>
              <th className="border px-4 py-2">Shift</th>
              <th className="border px-4 py-2">Status</th>
            </tr>
          </thead>
          <tbody>
            {staff.map((s) => (
              <tr key={s.id}>
                <td className="border px-4 py-2">{s.nurse_name}</td>
                <td className="border px-4 py-2">{s.phone_number}</td>
                <td className="border px-4 py-2">{s.shift_preference}</td>
                <td className="border px-4 py-2">{s.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
