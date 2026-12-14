<script setup>
import { ref, computed, onMounted, watch, inject } from 'vue'
import { useRoute } from 'vue-router'
import { useBookmarks } from '../composables/useBookmarks'
import { useAuth } from '../composables/useAuth'
import BookmarkCard from '../components/BookmarkCard.vue'
import BookmarkModal from '../components/BookmarkModal.vue'

const route = useRoute()
const toast = inject('toast')
const { isAdmin } = useAuth()
const { bookmarks, loading, offline, categories, tags, stats, filtered, load, create, update, remove } = useBookmarks()

const search = ref('')
const activeCategory = ref('')
const activeTag = ref('')
const showModal = ref(false)
const editing = ref(null)
const saving = ref(false)

const result = computed(() => filtered({
  q: search.value.trim(),
  category: activeCategory.value,
  tag: activeTag.value,
}))

onMounted(async () => {
  await load()
})

watch(() => route.query.add, (val) => {
  if (val === '1') openAdd()
}, { immediate: true })

function openAdd() {
  if (!isAdmin.value) {
    toast('收藏夹只有版主能修改，请先登录')
    return
  }
  editing.value = null
  showModal.value = true
}

function openEdit(bm) {
  if (!isAdmin.value) return
  editing.value = bm
  showModal.value = true
}

async function handleSubmit(data) {
  saving.value = true
  try {
    if (editing.value) {
      await update(editing.value.id, data)
      toast('已更新收藏')
    } else {
      await create(data)
      toast('已添加收藏')
    }
    showModal.value = false
  } catch (e) {
    toast(e.message || '保存失败')
    // 权限类失败：回滚乐观更新，避免本地多出一条实际不存在的收藏
    if (e.status === 401 || e.status === 403) await load()
  } finally {
    saving.value = false
  }
}

async function handleDelete(bm) {
  if (!confirm(`确定删除「${bm.title}」吗？`)) return
  try {
    await remove(bm.id)
    toast('已删除')
  } catch (e) {
    toast(e.message || '删除失败')
    if (e.status === 401 || e.status === 403) await load()
  }
}
</script>

<template>
  <main class="container section">
    <div v-if="offline" class="offline-banner">⚠️ GitHub 连接不稳定，当前显示本地缓存数据；你做的更改已保存，联网后会自动同步</div>
    <div class="toolbar">
      <div class="toolbar-top">
        <h1 class="page-title">我的收藏<span class="page-title-en">BOOKMARKS COLLECTION</span></h1>
        <div class="toolbar-actions">
          <span class="mode-badge">☁️ GitHub 云存储</span>
          <button v-if="isAdmin" class="btn btn-primary" @click="openAdd">＋ 添加收藏</button>
        </div>
      </div>
      <div class="search-row">
        <input v-model="search" class="search-input" type="search" placeholder="🔍 搜索标题、描述、链接或标签…">
      </div>
      <div class="filter-row">
        <button class="cat-chip" :class="{ active: !activeCategory }" @click="activeCategory = ''">全部</button>
        <button v-for="c in categories" :key="c.name" class="cat-chip"
          :class="{ active: activeCategory === c.name }" @click="activeCategory = c.name">
          {{ c.name }} <small>{{ c.count }}</small>
        </button>
      </div>
      <div class="filter-row">
        <select v-model="activeTag" class="tag-select">
          <option value="">全部标签</option>
          <option v-for="t in tags" :key="t.name" :value="t.name">{{ t.name }} ({{ t.count }})</option>
        </select>
      </div>
    </div>

    <div class="result-count">共 {{ result.length }} 条收藏</div>

    <div v-if="loading" class="loading"><div class="spinner"></div></div>
    <div v-else-if="result.length" class="cards-grid" style="position:relative">
      <transition-group name="bm-list">
        <BookmarkCard v-for="bm in result" :key="bm.id" :bm="bm" :readonly="!isAdmin" @edit="openEdit" @delete="handleDelete" />
      </transition-group>
    </div>
    <div v-else class="empty">
      <div class="empty-icon">🔖</div>
      <p v-if="search || activeCategory || activeTag">没有符合筛选条件的收藏，换个关键词试试～</p>
      <p v-else>还没有收藏任何网页，点击右上角「＋ 添加收藏」开始吧！</p>
    </div>

    <BookmarkModal :show="showModal" :editing="editing" :categories="categories"
      @close="showModal = false" @submit="handleSubmit" />
  </main>
</template>
