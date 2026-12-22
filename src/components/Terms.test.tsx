import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { TermsContent, TermsGate } from './Terms'

describe('TermsContent', () => {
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
