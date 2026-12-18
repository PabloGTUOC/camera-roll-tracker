import { mount } from '@vue/test-utils'
import { describe, it, expect } from 'vitest'

import HistoryTable from '../components/HistoryTable.vue'

const makeRoll = (overrides: Partial<{
  id: number
  model: string
  film_name: string
  load_date: string
  uploaded_to_nas: number
}>) => ({
  id: 1,
  model: 'Nikon FM2',
  film_name: 'Portra 400',
  iso: 400,
  format: '35mm',
  load_date: '2026-01-10',
  end_date: '2026-01-20',
  lab_name: 'Carmencita',
  sent_to_lab_date: '2026-01-21',
  scanned_at: '2026-01-25',
  uploaded_to_nas: 1,
  ...overrides,
})

describe('HistoryTable', () => {
  it('pins missing NAS backup rows first on default load_date sort and ignores NAS flag when sorting by Camera', async () => {
    const rolls = [
      makeRoll({ id: 1, model: 'Leica M6', load_date: '2026-04-01', uploaded_to_nas: 1 }),
      makeRoll({ id: 2, model: 'Pentax K1000', load_date: '2026-02-01', uploaded_to_nas: 0 }),
      makeRoll({ id: 3, model: 'Canon AE-1', load_date: '2026-03-01', uploaded_to_nas: 1 }),
      makeRoll({ id: 4, model: 'Hasselblad 500', load_date: '2026-03-15', uploaded_to_nas: 0 }),
    ]

    const wrapper = mount(HistoryTable, {
      props: { rolls },
    })

    const getModels = () =>
      wrapper.findAll('tbody tr').map((row) => row.find('td.bold').text())

    // Default: missing first (newest load_date first), then backed up (newest load_date first)
    expect(getModels()).toEqual(['Hasselblad 500', 'Pentax K1000', 'Leica M6', 'Canon AE-1'])

    // Click Camera header -> alphabetical regardless of uploaded_to_nas
    const cameraHeader = wrapper.findAll('thead th').find((th) => th.text().includes('Camera'))!
    await cameraHeader.trigger('click')

    expect(getModels()).toEqual(['Canon AE-1', 'Hasselblad 500', 'Leica M6', 'Pentax K1000'])
  })

  it('renders status labels instead of .nas-btn buttons when canEdit is false', () => {
    const rolls = [
      makeRoll({ id: 1, uploaded_to_nas: 1 }),
      makeRoll({ id: 2, uploaded_to_nas: 0 }),
    ]

    const wrapper = mount(HistoryTable, {
      props: { rolls, canEdit: false },
    })

    expect(wrapper.findAll('.nas-btn')).toHaveLength(0)
    expect(wrapper.text()).toContain('✓ Backup')
    expect(wrapper.text()).toContain('✗ Missing')
  })
})
