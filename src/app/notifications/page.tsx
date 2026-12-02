'use client'
import React, { useEffect, useState } from 'react'
import axios from 'axios'

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<any[]>([])
  const [loading, setLoading] = useState(false)

  const fetchNotifications = async () => {
    try {
      setLoading(true)
      const res = await axios.get('/api/v1/notifications?limit=100')
      setNotifications(res.data.data || [])
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  const markAllRead = async () => {
    try {
      await axios.patch('/api/v1/notifications/mark-all-read')
      fetchNotifications()
    } catch (err) {
      console.error(err)
    }
  }

  useEffect(() => {
    fetchNotifications()
  }, [])

  return (
    <div className="container mx-auto p-4">
      <div className="flex justify-between items-center mb-4">
        <h1 className="text-2xl font-bold">Notifications</h1>
        <button onClick={markAllRead} className="px-4 py-2 bg-blue-500 text-white rounded">
          Mark All Read
        </button>
      </div>
      {loading ? (
        <p>Loading...</p>
      ) : (
        <div className="space-y-2">
          {notifications.map((n) => (
            <div key={n.id} className={`p-4 border rounded ${n.is_read ? 'bg-gray-100' : 'bg-white'}`}>
              <h3 className="font-semibold">{n.title}</h3>
              <p className="text-sm text-gray-600">{n.description}</p>
              <small className="text-xs text-gray-400">{new Date(n.created_at).toLocaleString()}</small>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
