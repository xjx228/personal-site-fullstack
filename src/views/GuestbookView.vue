<script setup>
import { ref, computed, onMounted, inject } from 'vue'
import { useRouter } from 'vue-router'
import { useAuth } from '../composables/useAuth'

const router = useRouter()
const toast = inject('toast')
const { user, isLoggedIn, isAdmin, api } = useAuth()

const PAGE_SIZE = 5
const page = ref(1)
const messages = ref([])
const total = ref(0)
const loading = ref(false)

const announcements = ref([])
const annForm = ref({ title: '', content: '' })
const annEditing = ref(null) // id | null

const newContent = ref('')
const editingId = ref(null)
const editingContent = ref('')

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))

async function loadMessages() {
  loading.value = true
  try {
    const data = await api(`/api/messages?page=${page.value}&size=${PAGE_SIZE}`)
    messages.value = data.list
    total.value = data.total
  } catch (e) {
    toast(e.message)
  } finally {
    loading.value = false
  }
}

async function loadAnnouncements() {
  try {
    announcements.value = await api('/api/announcements')
  } catch (e) { /* ignore */ }
}

async function submitMessage() {
  if (!isLoggedIn.value) { router.push('/login'); return }
  if (!newContent.value.trim()) return
  try {
    await api('/api/messages', { method: 'POST', body: JSON.stringify({ content: newContent.value.trim() }) })
    newContent.value = ''
    page.value = 1
    await loadMessages()
    toast('留言已发布')
  } catch (e) {
    toast(e.message)
  }
}

async function deleteMessage(id) {
  if (!confirm('确定删除这条留言吗？')) return
  try {
    await api(`/api/messages/${id}`, { method: 'DELETE' })
    await loadMessages()
    toast('已删除')
  } catch (e) { toast(e.message) }
}

function startEdit(m) { editingId.value = m.id; editingContent.value = m.content }
function cancelEdit() { editingId.value = null; editingContent.value = '' }
async function saveEdit(id) {
  if (!editingContent.value.trim()) return
  try {
    await api(`/api/messages/${id}`, { method: 'PUT', body: JSON.stringify({ content: editingContent.value.trim() }) })
    cancelEdit()
    await loadMessages()
    toast('已更新')
  } catch (e) { toast(e.message) }
}

async function togglePin(m) {
  try {
    await api(`/api/messages/${m.id}/pin`, { method: 'PUT', body: JSON.stringify({ pin: !m.isPin }) })
    await loadMessages()
    toast(m.isPin ? '已取消置顶' : '已置顶')
  } catch (e) { toast(e.message) }
}
async function toggleFeature(m) {
  try {
    await api(`/api/messages/${m.id}/feature`, { method: 'PUT', body: JSON.stringify({ feature: !m.isFeature }) })
    await loadMessages()
    toast(m.isFeature ? '已取消精华' : '已设为精华')
  } catch (e) { toast(e.message) }
}

async function submitAnnouncement() {
  if (!annForm.value.title.trim() || !annForm.value.content.trim()) return
  try {
    if (annEditing.value) {
      await api(`/api/announcements/${annEditing.value}`, { method: 'PUT', body: JSON.stringify({ title: annForm.value.title.trim(), content: annForm.value.content.trim() }) })
      toast('动态已更新')
    } else {
      await api('/api/announcements', { method: 'POST', body: JSON.stringify({ title: annForm.value.title.trim(), content: annForm.value.content.trim() }) })
      toast('动态已发布')
    }
    annForm.value = { title: '', content: '' }
    annEditing.value = null
    await loadAnnouncements()
  } catch (e) { toast(e.message) }
}
function editAnnouncement(a) { annEditing.value = a.id; annForm.value = { title: a.title, content: a.content } }
function cancelAnnEdit() { annEditing.value = null; annForm.value = { title: '', content: '' } }
async function deleteAnnouncement(id) {
  if (!confirm('确定删除这条动态吗？')) return
  try {
    await api(`/api/announcements/${id}`, { method: 'DELETE' })
    await loadAnnouncements()
    toast('已删除')
  } catch (e) { toast(e.message) }
}

function goPage(p) { if (p >= 1 && p <= totalPages.value) { page.value = p; loadMessages() } }
function fmt(s) { return s ? String(s).slice(0, 16) : '' }

onMounted(() => { loadAnnouncements(); loadMessages() })
</script>

<template>
  <main class="container section">
    <h1 class="page-title">留言板<span class="page-title-en">MESSAGE BOARD</span></h1>

    <!-- 最新动态 -->
    <section class="ann-section">
      <div class="section-head"><h2>最新动态</h2></div>

      <!-- 版主动态发布/编辑表单 -->
      <form v-if="isAdmin" class="ann-form" @submit.prevent="submitAnnouncement">
        <input v-model="annForm.title" class="ann-input" maxlength="100" placeholder="动态标题">
        <textarea v-model="annForm.content" class="ann-textarea" rows="2" maxlength="2000" placeholder="动态内容…"></textarea>
        <div class="ann-actions">
          <button type="button" class="btn btn-ghost" v-if="annEditing" @click="cancelAnnEdit">取消编辑</button>
          <button type="submit" class="btn btn-primary">{{ annEditing ? '更新动态' : '发布动态' }}</button>
        </div>
      </form>

      <div v-if="!announcements.length && !loading" class="empty-mini">暂无动态</div>
      <transition-group name="card-in">
        <article v-for="a in announcements" :key="a.id" class="ann-card">
          <div class="ann-card-head">
            <h3 class="ann-title">📢 {{ a.title }}</h3>
            <div v-if="isAdmin" class="ann-manage">
              <button class="btn-icon" @click="editAnnouncement(a)">✏️</button>
              <button class="btn-icon danger" @click="deleteAnnouncement(a.id)">🗑️</button>
            </div>
          </div>
          <p class="ann-content">{{ a.content }}</p>
          <div class="ann-time">{{ fmt(a.createdAt) }}</div>
        </article>
      </transition-group>
    </section>

    <!-- 发留言 -->
    <section class="msg-section">
      <div class="section-head"><h2>发表留言</h2></div>
      <div v-if="!isLoggedIn" class="msg-login-hint">
        发布留言需要先 <router-link to="/login" class="link-more">登录 / 注册 →</router-link>
      </div>
      <form v-else class="msg-form" @submit.prevent="submitMessage">
        <textarea v-model="newContent" class="msg-textarea" rows="3" maxlength="500" :placeholder="`说点什么吧，${user.nickname || user.username}…`"></textarea>
        <div class="msg-form-foot">
          <span class="msg-count">{{ newContent.length }}/500</span>
          <button type="submit" class="btn btn-primary" :disabled="!newContent.trim()">发布留言</button>
        </div>
      </form>
    </section>

    <!-- 留言列表 -->
    <section class="msg-list-section">
      <div class="section-head">
        <h2>全部留言 <small class="msg-total">{{ total }}</small></h2>
      </div>
      <div v-if="loading" class="loading"><div class="spinner"></div></div>
      <div v-else-if="!messages.length" class="empty-mini">还没有留言，来抢沙发吧！</div>
      <transition-group v-else name="bm-list" tag="div" class="msg-list">
        <article v-for="m in messages" :key="m.id" class="msg-card" :class="{ pinned: m.isPin, featured: m.isFeature }">
          <div class="msg-card-head">
            <span class="msg-author">{{ m.username }}</span>
            <span v-if="m.isPin" class="badge badge-pin">置顶</span>
            <span v-if="m.isFeature" class="badge badge-feature">精华</span>
            <span class="msg-time">{{ fmt(m.createdAt) }}</span>
          </div>
          <p v-if="editingId !== m.id" class="msg-content">{{ m.content }}</p>
          <div v-else class="msg-edit">
            <textarea v-model="editingContent" class="msg-textarea" rows="3" maxlength="500"></textarea>
            <div class="msg-edit-actions">
              <button class="btn btn-ghost" @click="cancelEdit">取消</button>
              <button class="btn btn-primary" @click="saveEdit(m.id)">保存</button>
            </div>
          </div>
          <div v-if="editingId !== m.id && (m.userId === user?.id || isAdmin)" class="msg-actions">
            <button class="btn-icon" @click="startEdit(m)" title="编辑">✏️</button>
            <button class="btn-icon danger" @click="deleteMessage(m.id)" title="删除">🗑️</button>
            <button v-if="isAdmin" class="btn-icon" @click="togglePin(m)" :title="m.isPin ? '取消置顶' : '置顶'">📌</button>
            <button v-if="isAdmin" class="btn-icon" @click="toggleFeature(m)" :title="m.isFeature ? '取消精华' : '精华'">⭐</button>
          </div>
        </article>
      </transition-group>

      <!-- 分页 -->
      <div v-if="totalPages > 1" class="pagination">
        <button class="page-btn" :disabled="page <= 1" @click="goPage(page - 1)">‹ 上一页</button>
        <span class="page-info">{{ page }} / {{ totalPages }}</span>
        <button class="page-btn" :disabled="page >= totalPages" @click="goPage(page + 1)">下一页 ›</button>
      </div>
    </section>
  </main>
</template>
