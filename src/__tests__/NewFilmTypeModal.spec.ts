import { mount } from '@vue/test-utils'
import { describe, it, expect } from 'vitest'

import NewFilmTypeModal from '../components/NewFilmTypeModal.vue'

const baseInitial = {
  name: 'Portra 400',
  iso: 400,
  format: '35mm',
  expiration_date: '2027-06-15T00:00:00.000Z',
  quantity: 4,
  roll_count: 0,
}

describe('NewFilmTypeModal', () => {
  it('pre-fills all fields including date in edit mode', () => {
    const wrapper = mount(NewFilmTypeModal, {
      props: {
        mode: 'edit',
        initial: baseInitial,
      },
    })

    expect(wrapper.find('h2').text()).toBe('Edit Film Type')
    expect((wrapper.find('input[placeholder="Portra 400"]').element as HTMLInputElement).value).toBe('Portra 400')
    expect((wrapper.find('input[type="number"][min="1"]').element as HTMLInputElement).value).toBe('400')
    expect((wrapper.find('select').element as HTMLSelectElement).value).toBe('35mm')
    expect((wrapper.find('input[type="date"]').element as HTMLInputElement).value).toBe('2027-06-15')
    expect((wrapper.find('input[type="number"][min="0"]').element as HTMLInputElement).value).toBe('4')
    expect(wrapper.find('button[type="submit"]').text()).toBe('Save changes')
  })

  it('pre-fills name, iso, format and leaves expiry empty and quantity 0 in duplicate mode', () => {
    const wrapper = mount(NewFilmTypeModal, {
      props: {
        mode: 'duplicate',
        initial: baseInitial,
      },
    })

    expect(wrapper.find('h2').text()).toBe('New Batch')
    expect((wrapper.find('input[placeholder="Portra 400"]').element as HTMLInputElement).value).toBe('Portra 400')
    expect((wrapper.find('input[type="number"][min="1"]').element as HTMLInputElement).value).toBe('400')
    expect((wrapper.find('select').element as HTMLSelectElement).value).toBe('35mm')
    expect((wrapper.find('input[type="date"]').element as HTMLInputElement).value).toBe('')
    expect((wrapper.find('input[type="number"][min="0"]').element as HTMLInputElement).value).toBe('0')
    expect(wrapper.find('button[type="submit"]').text()).toBe('Save film type')
  })

  it('disables format select in edit mode when roll_count > 0 and enables it when roll_count is 0', () => {
    const lockedWrapper = mount(NewFilmTypeModal, {
      props: {
        mode: 'edit',
        initial: { ...baseInitial, roll_count: 3 },
      },
    })

    expect((lockedWrapper.find('select').element as HTMLSelectElement).disabled).toBe(true)
    expect(lockedWrapper.text()).toContain('Format is locked: this film has been used in 3 roll(s).')

    const unlockedWrapper = mount(NewFilmTypeModal, {
      props: {
        mode: 'edit',
        initial: { ...baseInitial, roll_count: 0 },
      },
    })

    expect((unlockedWrapper.find('select').element as HTMLSelectElement).disabled).toBe(false)
    expect(unlockedWrapper.text()).not.toContain('Format is locked')
  })

  it('emits save with edited values in edit mode', async () => {
    const wrapper = mount(NewFilmTypeModal, {
      props: {
        mode: 'edit',
        initial: baseInitial,
      },
    })

    await wrapper.find('input[placeholder="Portra 400"]').setValue('Portra 800')
    await wrapper.find('input[type="number"][min="1"]').setValue(800)
    await wrapper.find('select').setValue('120mm')
    await wrapper.find('input[type="date"]').setValue('2028-01-20')
    await wrapper.find('input[type="number"][min="0"]').setValue(7)
    await wrapper.find('form').trigger('submit.prevent')

    expect(wrapper.emitted('save')).toEqual([
      [
        {
          name: 'Portra 800',
          iso: 800,
          format: '120mm',
          expiration_date: '2028-01-20',
          quantity: 7,
        },
      ],
    ])
  })
})
