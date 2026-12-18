import { mount, flushPromises } from '@vue/test-utils'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

import App from '../App.vue'

describe('App', () => {
  beforeEach(() => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, String(v)) },
      removeItem: (k: string) => { store.delete(k) },
      clear: () => { store.clear() },
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('renders camera cards with active roll details', async () => {
    const responses = [
      [
        { id: 1, model: 'Pentax K1000', supported_film_type: '35mm' },
        { id: 2, model: 'Hasselblad 500', supported_film_type: '120mm' },
      ],
      [
        { id: 10, name: 'Portra 400', iso: 400, format: '35mm', expiration_date: '2030-01-01', quantity: 5 },
        { id: 11, name: 'HP5', iso: 400, format: '120mm', expiration_date: '2030-01-01', quantity: 2 },
      ],
      [
        {
          id: 99,
          camera_id: 1,
          film_type_id: 10,
          load_date: '2024-01-10',
          end_date: null,
          model: 'Pentax K1000',
          film_name: 'Portra 400',
          iso: 400,
          expiration_date: '2030-01-01',
        },
      ],
      [], // developmentRolls mock response
      [], // historyRolls mock response
    ]

    localStorage.setItem('crt-edit-token', 'secret-token')

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/api/auth/check') {
          return { ok: true, status: 204, json: async () => ({}) }
        }
        return {
          ok: true,
          json: async () => responses.shift(),
        }
      }) as unknown as typeof fetch,
    )

    const wrapper = mount(App)
    await flushPromises()

    expect(wrapper.text()).toContain('Film Roll Tracker')
    expect(wrapper.text()).toContain('Pentax K1000')
    expect(wrapper.text()).toContain('Portra 400')
  })

  it('places a loaded 120mm camera under Loaded and not under Medium format', async () => {
    const responses = [
      [
        { id: 1, model: 'Hasselblad 500', supported_film_type: '120mm' },
        { id: 2, model: 'Mamiya RB67', supported_film_type: '120mm' },
      ],
      [],
      [
        {
          id: 101,
          camera_id: 1,
          film_type_id: 11,
          load_date: '2024-02-01',
          end_date: null,
          model: 'Hasselblad 500',
          film_name: 'HP5',
          iso: 400,
          expiration_date: '2030-01-01',
        },
      ],
      [],
      [],
      null,
    ]

    localStorage.setItem('crt-edit-token', 'secret-token')

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/api/auth/check') {
          return { ok: true, status: 204, json: async () => ({}) }
        }
        return {
          ok: true,
          json: async () => responses.shift(),
        }
      }) as unknown as typeof fetch,
    )

    const wrapper = mount(App)
    await flushPromises()

    const sections = wrapper.findAll('.camera-section')
    expect(sections).toHaveLength(2)

    expect(sections[0]!.find('h2').text()).toBe('Loaded · 1')
    expect(sections[0]!.text()).toContain('Hasselblad 500')
    expect(sections[0]!.text()).not.toContain('Mamiya RB67')

    expect(sections[1]!.find('h2').text()).toBe('Medium format · 1')
    expect(sections[1]!.text()).toContain('Mamiya RB67')
    expect(sections[1]!.text()).not.toContain('Hasselblad 500')
  })

  it('deduplicates lab suggestions accent-insensitively keeping most frequent spelling', async () => {
    const makeHist = (id: number, lab_name: string) => ({
      id,
      camera_id: 1,
      film_type_id: 10,
      model: 'Nikon FM2',
      film_name: 'Portra 400',
      iso: 400,
      format: '35mm',
      load_date: '2026-01-01',
      end_date: '2026-01-10',
      lab_name,
      sent_to_lab_date: '2026-01-11',
      scanned_at: '2026-01-15',
      uploaded_to_nas: 1,
    })

    const responses = [
      [],
      [],
      [],
      [
        {
          id: 50,
          camera_id: 1,
          film_type_id: 10,
          model: 'Nikon FM2',
          film_name: 'Portra 400',
          iso: 400,
          format: '35mm',
          load_date: '2026-02-01',
          end_date: '2026-02-10',
          lab_name: null,
          sent_to_lab_date: null,
          scanned_at: null,
          uploaded_to_nas: 0,
        },
      ],
      [
        makeHist(1, 'Berlin Photo Studio'),
        makeHist(2, 'Berlin Photo Studio'),
        makeHist(3, 'Berlin Photo Studio'),
        makeHist(4, 'Berlín Photo Studio'),
      ],
      null,
    ]

    localStorage.setItem('crt-edit-token', 'secret-token')

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/api/auth/check') {
          return { ok: true, status: 204, json: async () => ({}) }
        }
        return {
          ok: true,
          json: async () => responses.shift(),
        }
      }) as unknown as typeof fetch,
    )

    const wrapper = mount(App)
    await flushPromises()

    const devBtn = wrapper.findAll('header .btn').find((b) => b.text().includes('Development'))!
    await devBtn.trigger('click')

    const options = wrapper.findAll('datalist option').map((o) => o.attributes('value'))
    expect(options).toEqual(['Berlin Photo Studio'])
  })

  it('hides edit buttons when locked and shows them with Editing enabled badge after unlocking', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/api/auth/check') {
          return { ok: true, status: 204, json: async () => ({}) }
        }
        if (url.startsWith('/api/rolls/stats')) {
          return { ok: true, json: async () => null }
        }
        return { ok: true, json: async () => [] }
      }) as unknown as typeof fetch,
    )

    const wrapper = mount(App)
    await flushPromises()

    expect(wrapper.find('.token-input').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('Load Roll')
    expect(wrapper.text()).not.toContain('New Camera')

    await wrapper.find('.token-input').setValue('my-secret-token')
    await wrapper.find('form.token-bar').trigger('submit.prevent')
    await flushPromises()

    expect(wrapper.find('.token-input').exists()).toBe(false)
    expect(wrapper.find('.token-badge').text()).toBe('Editing enabled')
    expect(wrapper.text()).toContain('Load Roll')
    expect(wrapper.text()).toContain('New Camera')
  })
})
