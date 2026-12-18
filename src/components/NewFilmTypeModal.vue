<script setup lang="ts">
import { computed, ref, watch } from 'vue'

type FilmTypeInitial = {
  name: string
  iso: number
  format: string
  expiration_date: string
  quantity: number
  roll_count?: number
}

type FilmTypePayload = {
  name: string
  iso: number
  format: string
  expiration_date: string
  quantity: number
}

const props = withDefaults(
  defineProps<{
    mode?: 'create' | 'edit' | 'duplicate'
    initial?: FilmTypeInitial
  }>(),
  {
    mode: 'create',
  },
)

const emit = defineEmits<{
  close: []
  create: [payload: FilmTypePayload]
  save: [payload: FilmTypePayload]
}>()

const name = ref('')
const iso = ref<number | null>(null)
const format = ref('')
const expirationDate = ref('')
const quantity = ref<number>(0)

const resetFromProps = () => {
  if (props.mode === 'edit' && props.initial) {
    name.value = props.initial.name
    iso.value = props.initial.iso
    format.value = props.initial.format
    expirationDate.value = props.initial.expiration_date.slice(0, 10)
    quantity.value = props.initial.quantity
  } else if (props.mode === 'duplicate' && props.initial) {
    name.value = props.initial.name
    iso.value = props.initial.iso
    format.value = props.initial.format
    expirationDate.value = ''
    quantity.value = 0
  } else {
    name.value = ''
    iso.value = null
    format.value = ''
    expirationDate.value = ''
    quantity.value = 0
  }
}

watch(() => [props.mode, props.initial] as const, resetFromProps, { immediate: true })

const modalTitle = computed(() => {
  if (props.mode === 'edit') return 'Edit Film Type'
  if (props.mode === 'duplicate') return 'New Batch'
  return 'New Film Type'
})

const submitLabel = computed(() =>
  props.mode === 'edit' ? 'Save changes' : 'Save film type',
)

const rollCount = computed(() => props.initial?.roll_count ?? 0)
const isFormatLocked = computed(() => props.mode === 'edit' && rollCount.value > 0)

const hasSensitiveEdit = computed(() => {
  if (!isFormatLocked.value || !props.initial) return false
  return (
    name.value !== props.initial.name ||
    expirationDate.value !== props.initial.expiration_date.slice(0, 10)
  )
})

const submit = () => {
  if (!name.value.trim() || !iso.value || !format.value || !expirationDate.value) return
  const payload: FilmTypePayload = {
    name: name.value,
    iso: Number(iso.value),
    format: format.value,
    expiration_date: expirationDate.value,
    quantity: Number(quantity.value || 0),
  }

  if (props.mode === 'edit') {
    emit('save', payload)
    return
  }

  emit('create', payload)
  name.value = ''
  iso.value = null
  format.value = ''
  expirationDate.value = ''
  quantity.value = 0
}
</script>

<template>
  <div class="overlay">
    <div class="modal">
      <header>
        <h2>{{ modalTitle }}</h2>
        <button class="close-btn" type="button" @click="emit('close')">✕</button>
      </header>
      <form class="form" @submit.prevent="submit">
        <label class="field-label">
          Name
          <input v-model="name" placeholder="Portra 400" />
        </label>
        <label class="field-label">
          ISO
          <input v-model.number="iso" type="number" min="1" placeholder="400" />
        </label>
        <label class="field-label">
          Format
          <select v-model="format" :disabled="isFormatLocked">
            <option value="" disabled>Select format</option>
            <option value="35mm">35mm</option>
            <option value="120mm">120mm</option>
          </select>
          <span v-if="isFormatLocked" class="field-hint">
            Format is locked: this film has been used in {{ rollCount }} roll(s).
          </span>
        </label>
        <label class="field-label">
          Expiration date
          <input v-model="expirationDate" type="date" />
        </label>
        <p v-if="hasSensitiveEdit" class="field-warning">
          This film has been used in {{ rollCount }} roll(s). Changing it also changes what those rolls show. For new rolls with a different expiry, use Duplicate instead.
        </p>
        <label class="field-label">
          Quantity (rolls in stock)
          <input v-model.number="quantity" type="number" min="0" placeholder="0" />
        </label>
        <button class="submit-btn" type="submit" :disabled="!name.trim() || !iso || !format || !expirationDate">
          {{ submitLabel }}
        </button>
      </form>
    </div>
  </div>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.4);
  display: grid;
  place-items: center;
  padding: 18px;
  z-index: 10;
}

.modal {
  background: #fff;
  border: 2px solid #111;
  border-radius: 12px;
  padding: 24px;
  width: min(440px, 100%);
  box-shadow: 6px 6px 0 #111;
}

header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
}

h2 {
  margin: 0;
  font-size: 20px;
  font-weight: 900;
  text-transform: uppercase;
  letter-spacing: -0.01em;
}

.close-btn {
  background: transparent;
  border: 1.5px solid #ccc;
  border-radius: 6px;
  width: 28px;
  height: 28px;
  cursor: pointer;
  font-size: 12px;
  color: #666;
  display: flex;
  align-items: center;
  justify-content: center;
}

.close-btn:hover { border-color: #111; color: #111; }

.form { display: flex; flex-direction: column; gap: 14px; }

.field-label {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 11px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #555;
}

input, select {
  background: #f5f5f3;
  border: 2px solid #111;
  border-radius: 8px;
  padding: 10px 12px;
  color: #111;
  font-size: 14px;
  font-weight: 600;
}

select:disabled {
  background: #e5e5e3;
  color: #777;
  cursor: not-allowed;
}

.field-hint {
  font-size: 11px;
  font-weight: 600;
  text-transform: none;
  letter-spacing: 0;
  color: #666;
}

.field-warning {
  margin: 0;
  padding: 10px 12px;
  border: 1.5px solid #d97706;
  border-radius: 8px;
  background: #fef3c7;
  color: #92400e;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.4;
}

.submit-btn {
  background: #111;
  color: #fff;
  border: 2px solid #111;
  border-radius: 8px;
  padding: 12px 16px;
  font-weight: 800;
  font-size: 13px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  cursor: pointer;
  box-shadow: 3px 3px 0 #111;
  transition: transform 0.1s, box-shadow 0.1s;
}

.submit-btn:hover:not(:disabled) {
  transform: translate(-1px, -1px);
  box-shadow: 4px 4px 0 #111;
}

.submit-btn:disabled {
  background: #ccc;
  border-color: #ccc;
  color: #888;
  box-shadow: none;
  cursor: not-allowed;
}
</style>
