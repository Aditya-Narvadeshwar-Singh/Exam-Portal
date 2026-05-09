import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'
import { useState } from 'react'

const NotificationsBell = () => {
  const [open, setOpen] = useState(false)
  const queryClient = useQueryClient()

  const { data: items } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => (await axios.get('/api/notifications/my')).data,
    refetchInterval: 15000
  })

  const unread = (items || []).filter(n => !n.read_at).length

  const markRead = useMutation({
    mutationFn: async (id) => (await axios.post(`/api/notifications/${id}/read`)).data,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['notifications'] })
    }
  })

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(v => !v)}
        className="relative px-3 py-2 bg-white border border-gray-200 rounded-md hover:bg-gray-50"
      >
        <span className="text-sm font-medium">Notifications</span>
        {unread > 0 && (
          <span className="ml-2 inline-flex items-center justify-center text-xs font-bold bg-red-600 text-white rounded-full w-5 h-5">
            {unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-96 max-w-[90vw] bg-white border border-gray-200 rounded-lg shadow-lg z-50">
          <div className="px-4 py-3 border-b font-semibold">Latest</div>
          <div className="max-h-80 overflow-y-auto">
            {(items || []).length === 0 ? (
              <div className="px-4 py-6 text-sm text-gray-500">No notifications</div>
            ) : (
              (items || []).map(n => (
                <div key={n.id} className="px-4 py-3 border-b">
                  <div className="flex justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium">{n.title}</div>
                      <div className="text-sm text-gray-600">{n.message}</div>
                      <div className="text-xs text-gray-400 mt-1">{new Date(n.createdAt).toLocaleString()}</div>
                    </div>
                    {!n.read_at && (
                      <button
                        onClick={() => markRead.mutate(n.id)}
                        className="text-xs text-indigo-600 hover:text-indigo-800"
                      >
                        Mark read
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default NotificationsBell

