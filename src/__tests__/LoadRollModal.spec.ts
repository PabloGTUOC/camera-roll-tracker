import { mount } from '@vue/test-utils'
import { describe, it, expect } from 'vitest'

import LoadRollModal from '../components/LoadRollModal.vue'

describe('LoadRollModal', () => {
  it('lists same-name film batches ordered oldest expiry first with exp MM/YYYY and quantity left', async () => {
    const wrapper = mount(LoadRollModal, {
      props: {
        cameras: [{ id: 1, model: 'Nikon FM2', supported_film_type: '35mm' }],
        filmTypes: [
          {
            id: 2,
            name: 'Portra 400',
            iso: 400,
            format: '35mm',
            expiration_date: '2029-11-30T00:00:00.000Z',
            quantity: 5,
          },
          {
            id: 1,
            name: 'Portra 400',
            iso: 400,
            format: '35mm',
            expiration_date: '2029-03-31T00:00:00.000Z',
            quantity: 2,
          },
        ],
        activeRollMap: new Map(),
      },
    })

    const selects = wrapper.findAll('select')
    await selects[0]!.setValue('1')

    const filmOptions = selects[1]!
      .findAll('option')
      .filter((option) => !(option.element as HTMLOptionElement).disabled)

    expect(filmOptions).toHaveLength(2)
    expect(filmOptions[0]!.text()).toBe('Portra 400 · ISO 400 (35mm) · exp 03/2029 · 2 left')
    expect(filmOptions[1]!.text()).toBe('Portra 400 · ISO 400 (35mm) · exp 11/2029 · 5 left')
  })
})
