import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { TermsContent, TermsGate } from './Terms'

describe('TermsContent', () => {
  it('explica el asistente IA: a dónde van los mensajes, costos, errores y riesgo de bloqueo', () => {
    render(<TermsContent />)
    expect(screen.getByRole('heading', { name: /Asistente IA/ })).toBeInTheDocument()
    for (const t of [/se envían al proveedor que elijas/, /API key \(cifrada/, /30 minutos sin actividad/, /lo cobra ese proveedor/, /pueden ser incorrectas/, /restrinja tu número/, /aviso de cada mensaje nuevo/, /hasta 24 horas/, /en tu nombre, sin que los revises/]) {
      expect(screen.getByText(t)).toBeInTheDocument()
    }
  })

  it('cubre datos, eliminación de cuenta y política de uso', () => {
    render(<TermsContent />)
    for (const t of [
      /Datos que guarda el servicio/,
      /Datos que no guarda/,
      /Eliminar tu cuenta y tus datos/,
      /Política de uso/,
    ]) {
      expect(screen.getByRole('heading', { name: t })).toBeInTheDocument()
    }
    expect(screen.getByText(/se borran de forma definitiva/i)).toBeInTheDocument()
    expect(screen.getByText(/único responsable del uso/)).toBeInTheDocument()
    expect(screen.getByText(/solo para escribir a personas y grupos que conoces/)).toBeInTheDocument()
    expect(screen.getByText(/de forma moderada/)).toBeInTheDocument()
  })
})

describe('TermsGate', () => {
  it('no deja continuar hasta marcar la casilla', async () => {
    const onAccept = vi.fn()
    const user = userEvent.setup()
    render(<TermsGate onAccept={onAccept} onSignOut={vi.fn()} />)

    const button = screen.getByRole('button', { name: 'Aceptar y continuar' })
    expect(button).toBeDisabled()
    await user.click(screen.getByRole('checkbox', { name: /términos y condiciones/i }))
    expect(button).toBeEnabled()
    await user.click(button)
    expect(onAccept).toHaveBeenCalledTimes(1)
  })

  it('permite cerrar sesión sin aceptar', async () => {
    const onSignOut = vi.fn()
    const user = userEvent.setup()
    render(<TermsGate onAccept={vi.fn()} onSignOut={onSignOut} />)
    await user.click(screen.getByRole('button', { name: 'Cerrar sesión' }))
    expect(onSignOut).toHaveBeenCalled()
  })
})
