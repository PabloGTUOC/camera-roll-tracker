import { mount } from '@vue/test-utils'
import { describe, it, expect } from 'vitest'

import DevelopmentRollCard from '../components/DevelopmentRollCard.vue'

const baseRoll = {
  id: 7,
  camera_id: 1,
  film_type_id: 2,
  model: 'Nikon FM2',
  film_name: 'Portra 400',
  iso: 400,
  format: '35mm',
  load_date: '2026-01-10',
  end_date: '2026-01-20',
  lab_name: null,
  sent_to_lab_date: null,
  scanned_at: null,
}

describe('DevelopmentRollCard', () => {
  it('renders datalist options from labSuggestions and normalizes matching case-insensitive lab name on submit', async () => {
    const wrapper = mount(DevelopmentRollCard, {
      props: {
        roll: baseRoll,
        labSuggestions: ['Berlin Photo Studio', 'Carmencita'],
        canEdit: true,
      },
    })

    const datalist = wrapper.find('datalist#lab-suggestions-7')
    expect(datalist.exists()).toBe(true)
    const options = datalist.findAll('option').map((o) => o.attributes('value'))
    expect(options).toEqual(['Berlin Photo Studio', 'Carmencita'])

    const labInput = wrapper.find('input[type="text"]')
    expect(labInput.attributes('list')).toBe('lab-suggestions-7')
    await labInput.setValue(' berlin photo studio ')

    await wrapper.find('button.action-btn').trigger('click')

    const emitted = wrapper.emitted('sendToLab')
    expect(emitted).toHaveLength(1)
    expect(emitted![0]![0]).toMatchObject({
      id: 7,
      lab_name: 'Berlin Photo Studio',
    })
  })

  it('matches accented input against unaccented suggestion case- and accent-insensitively', async () => {
    const wrapper = mount(DevelopmentRollCard, {
      props: {
        roll: baseRoll,
        labSuggestions: ['Berlin Photo Studio', 'Carmencita'],
        canEdit: true,
      },
    })

    await wrapper.find('input[type="text"]').setValue('berlín photo studio')
    await wrapper.find('button.action-btn').trigger('click')

    const emitted = wrapper.emitted('sendToLab')
    expect(emitted).toHaveLength(1)
    expect(emitted![0]![0]).toMatchObject({
      id: 7,
      lab_name: 'Berlin Photo Studio',
    })
  })
})
