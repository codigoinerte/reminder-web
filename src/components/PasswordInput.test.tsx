import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { PasswordInput } from './PasswordInput'

const setup = () => {
  render(<PasswordInput aria-label="Contraseña" defaultValue="secreto123" />)
  return userEvent.setup()
}

describe('PasswordInput', () => {
  it('oculta la contraseña por defecto', () => {
    setup()
    expect(screen.getByLabelText('Contraseña')).toHaveAttribute('type', 'password')
    expect(screen.getByRole('button', { name: 'Mostrar contraseña' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('el ojo la muestra y la vuelve a ocultar', async () => {
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Mostrar contraseña' }))
    expect(screen.getByLabelText('Contraseña')).toHaveAttribute('type', 'text')
    expect(screen.getByRole('button', { name: 'Ocultar contraseña' })).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: 'Ocultar contraseña' }))
    expect(screen.getByLabelText('Contraseña')).toHaveAttribute('type', 'password')
  })

  it('mantiene el foco en el campo al pulsar el ojo', async () => {
    const user = setup()
    await user.click(screen.getByLabelText('Contraseña'))
    await user.click(screen.getByRole('button', { name: 'Mostrar contraseña' }))
    expect(screen.getByLabelText('Contraseña')).toHaveFocus()
  })

  it('no envía el formulario al pulsar el ojo', async () => {
    let submitted = false
    render(
      <form onSubmit={(e) => { e.preventDefault(); submitted = true }}>
        <PasswordInput aria-label="Contraseña" />
      </form>,
    )
    await userEvent.setup().click(screen.getByRole('button', { name: 'Mostrar contraseña' }))
    expect(submitted).toBe(false)
  })

  it('avisa cuando Bloq Mayús está activado y deja de avisar al salir del campo', () => {
    setup()
    const field = screen.getByLabelText('Contraseña')
    fireEvent.keyDown(field, { key: 'a', modifierCapsLock: true })
    expect(screen.getByRole('status')).toHaveTextContent('Bloq Mayús está activado')

    fireEvent.blur(field)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('no avisa si Bloq Mayús está apagado', () => {
    setup()
    fireEvent.keyDown(screen.getByLabelText('Contraseña'), { key: 'a', modifierCapsLock: false })
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('puede empezar mostrando la contraseña', () => {
    render(<PasswordInput aria-label="Contraseña" defaultVisible />)
    expect(screen.getByLabelText('Contraseña')).toHaveAttribute('type', 'text')
    expect(screen.getByRole('button', { name: 'Ocultar contraseña' })).toBeInTheDocument()
  })
})
