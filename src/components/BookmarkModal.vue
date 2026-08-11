<script setup>
import { ref, watch, computed } from 'vue'

const props = defineProps({
  show: { type: Boolean, default: false },
  editing: { type: Object, default: null },
  categories: { type: Array, default: () => [] },
})
const emit = defineEmits(['close', 'submit'])

const form = ref({ title: '', url: '', category: '', description: '', tags: '' })

const isEdit = computed(() => !!props.editing)

watch(() => props.show, (val) => {
  if (!val) return
  if (props.editing) {
    form.value = {
      title: props.editing.title || '',
      url: props.editing.url || '',
      category: props.editing.category || '',
      description: props.editing.description || '',
      tags: (props.editing.tags || []).join(', '),
    }
  } else {
    form.value = { title: '', url: '', category: '', description: '', tags: '' }
  }
})

function handleSubmit() {
  const data = {
    title: form.value.title.trim(),
    url: form.value.url.trim(),
    category: form.value.category.trim() || '未分类',
    description: form.value.description.trim(),
    tags: form.value.tags.split(/[,，]/).map((s) => s.trim()).filter(Boolean),
  }
  emit('submit', data)
}
</script>

<template>
  <transition name="modal">
    <div v-if="show" class="modal-backdrop" @click.self="emit('close')">
      <div class="modal">
        <h3>{{ isEdit ? '编辑收藏' : '添加收藏' }}</h3>
        <form @submit.prevent="handleSubmit">
          <div class="form-field">
            <label>标题 *</label>
            <input v-model="form.title" required maxlength="200" placeholder="网页标题（留空自动取域名）">
          </div>
          <div class="form-field">
            <label>链接 URL *</label>
            <input v-model="form.url" type="url" required placeholder="https://example.com">
          </div>
          <div class="form-field">
            <label>分类</label>
            <input v-model="form.category" list="categoryList" maxlength="50" placeholder="如：技术 / 设计 / 阅读">
            <datalist id="categoryList">
              <option v-for="c in categories" :key="c.name" :value="c.name" />
            </datalist>
          </div>
          <div class="form-field">
            <label>描述</label>
            <textarea v-model="form.description" rows="3" maxlength="500" placeholder="简单描述这个网页的内容…"></textarea>
          </div>
          <div class="form-field">
            <label>标签（用逗号分隔）</label>
            <input v-model="form.tags" placeholder="前端, JavaScript, 教程">
          </div>
          <div class="modal-actions">
            <button type="button" class="btn btn-ghost" @click="emit('close')">取消</button>
            <button type="submit" class="btn btn-primary">保存</button>
          </div>
        </form>
      </div>
    </div>
  </transition>
</template>
