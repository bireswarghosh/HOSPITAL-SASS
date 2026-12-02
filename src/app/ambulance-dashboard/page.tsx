'use client'
import React, { useEffect, useState } from 'react'
import axios from 'axios'

export default function AmbulanceDashboardPage() {
  const [drivers, setDrivers] = useState<any[]>([])
  const [loading, setLoading] = useState(false)

  const fetchDrivers = async () => {
    try {
      setLoading(true)
      const res = await axios.get('/api/v1/ambulance/drivers')
      setDrivers(res.data.data || [])
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchDrivers()
  }, [])

  return (
    <div className="container mx-auto p-4">
      <h1 className="text-2xl font-bold mb-4">Ambulance Dashboard</h1>
      {loading ? <p>Loading...</p> : (
        <table className="min-w-full border">
          <thead>
            <tr className="bg-gray-100">
              <th className="border px-4 py-2">Driver</th>
              <th className="border px-4 py-2">Phone</th>
              <th className="border px-4 py-2">Vehicle</th>
              <th className="border px-4 py-2">Status</th>
            </tr>
          </thead>
          <tbody>
            {drivers.map((d) => (
              <tr key={d.id}>
                <td className="border px-4 py-2">{d.driver_name}</td>
                <td className="border px-4 py-2">{d.phone_number}</td>
                <td className="border px-4 py-2">{d.vehicle_number}</td>
                <td className="border px-4 py-2">{d.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
