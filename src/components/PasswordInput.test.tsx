import { render, screen } from '@testing-library/react'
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
})
