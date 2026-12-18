import { mount } from '@vue/test-utils'
import { describe, it, expect } from 'vitest'

import DashboardView from '../components/DashboardView.vue'

const baseStats = {
  summary: { active: 2, in_development: 1, finished: 5, total: 8 },
  perCamera: [{ model: 'Nikon FM2', total: 5 }],
  perMonth: [{ month: '2026-01', count: 3 }],
  perFilm: [{ name: 'Portra 400', format: '35mm', count: 5 }],
  formatSplit: [{ format: '35mm', count: 8 }],
  perLab: [
    { lab: 'Carmencita', count: 4, at_lab: 1, avg_days: '6.5' },
    { lab: 'Local Lab', count: 2, at_lab: 0, avg_days: null },
  ],
  range: { from: '2026-01-01', to: '2026-12-18', first_load_date: '2024-03-01' },
}

describe('DashboardView', () => {
  it('emits update:range with the expected preset when clicking a preset button', async () => {
    const wrapper = mount(DashboardView, {
      props: {
        stats: baseStats,
        range: { preset: '12m', from: '2026-01-01', to: '2026-12-18' },
      },
    })

    const allTimeBtn = wrapper.findAll('.range-btn').find(btn => btn.text() === 'All time')!
    await allTimeBtn.trigger('click')

    expect(wrapper.emitted('update:range')).toEqual([
      [{ preset: 'all', from: '', to: '' }],
    ])
  })

  it('renders Rolls per Lab rows with count, avg days, and at lab now', () => {
    const wrapper = mount(DashboardView, {
      props: {
        stats: baseStats,
        range: { preset: '12m', from: '2026-01-01', to: '2026-12-18' },
      },
    })

    const labSection = wrapper.findAll('section.section').find(s => s.find('h2').text() === 'Rolls per Lab')!
    const rows = labSection.findAll('.bar-row')
    expect(rows).toHaveLength(2)

    expect(rows[0]!.text()).toContain('Carmencita')
    expect(rows[0]!.text()).toContain('avg 6.5 days · 1 at lab now')
    expect(rows[0]!.find('.bar-val').text()).toBe('4')

    expect(rows[1]!.text()).toContain('Local Lab')
    expect(rows[1]!.text()).not.toContain('avg')
    expect(rows[1]!.text()).not.toContain('at lab now')
    expect(rows[1]!.find('.bar-val').text()).toBe('2')
  })

  it('shows an inline error and does not emit when Custom From > To', async () => {
    const wrapper = mount(DashboardView, {
      props: {
        stats: baseStats,
        range: { preset: 'custom', from: '2026-05-01', to: '2026-06-01' },
      },
    })

    const dateInputs = wrapper.findAll('.date-input')
    await dateInputs[0]!.setValue('2026-08-01')

    expect(wrapper.find('.range-error').text()).toBe('From date must be on or before To date.')
    expect(wrapper.emitted('update:range')).toBeUndefined()
  })
})
