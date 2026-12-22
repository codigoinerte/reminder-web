import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import * as api from './api'
import { LIMITS } from './limits'
import type { Schedule, ScheduleInput } from './types'

const KEY = ['schedules'] as const

export function useSchedules() {
  return useQuery({
    queryKey: KEY,
    queryFn: api.listSchedules,
    // El estado (enviado/falló) lo cambia el scheduler del backend.
    refetchInterval: 30_000,
  })
}

/** Máximo de destinatarios por recordatorio (lo define el servidor; si falla, el valor por defecto). */
export function useMaxRecipients(): number {
  const { data } = useQuery({
    queryKey: ['limits'],
    queryFn: api.getLimits,
    staleTime: Infinity,
    retry: 1,
  })
  const n = data?.maxRecipients
  return Number.isInteger(n) && n! >= 1 ? n! : LIMITS.recipients
}

export function useToggleSchedule() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      api.toggleSchedule(id, enabled),
    onMutate: async ({ id, enabled }) => {
      await qc.cancelQueries({ queryKey: KEY })
      const prev = qc.getQueryData<Schedule[]>(KEY)
      qc.setQueryData<Schedule[]>(KEY, (list) =>
        list?.map((s) =>
          s.id === id
            ? { ...s, enabled, status: enabled ? 'scheduled' : 'disabled' }
            : s,
        ),
      )
      return { prev }
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(KEY, ctx.prev)
      toast.error('No se pudo actualizar el recordatorio.')
    },
    onSuccess: (_d, { enabled }) =>
      toast.success(enabled ? 'Recordatorio activado' : 'Recordatorio pausado'),
    onSettled: () => qc.invalidateQueries({ queryKey: KEY }),
  })
}

export function useSaveSchedule() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: ScheduleInput }) =>
      id ? api.updateSchedule(id, input) : api.createSchedule(input),
    onSuccess: (_d, { id }) => {
      toast.success(id ? 'Cambios guardados' : 'Recordatorio creado')
      return qc.invalidateQueries({ queryKey: KEY })
    },
  })
}

export function useDeleteSchedule() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.deleteSchedule(id),
    onSuccess: () => {
      toast.success('Recordatorio eliminado')
      return qc.invalidateQueries({ queryKey: KEY })
    },
    onError: () => toast.error('No se pudo eliminar.'),
  })
}
