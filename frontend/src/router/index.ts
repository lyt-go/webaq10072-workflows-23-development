import { createRouter, createWebHistory } from 'vue-router'

import Overview from '@/views/Overview.vue'
import WorkbenchView from '@/views/WorkbenchView.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'overview', component: Overview },
    { path: '/handover/materials', name: 'handover-materials', component: () => import('@/views/MaterialDesk.vue') },
    { path: '/handover/desk', name: 'handover-desk', component: () => import('@/views/HandoverDesk.vue') },
    { path: '/handover/published', name: 'handover-published', component: () => import('@/views/PublishedMaterial.vue') },
    { path: '/handover/audit', name: 'handover-audit', component: () => import('@/views/HandoverAudit.vue') },
    { path: '/handover/review', name: 'receipt-review', component: () => import('@/views/ReceiptReview.vue') },
    { path: '/correction', name: 'proof-correction', component: () => import('@/views/ProofCorrectionDesk.vue') },
    { path: '/:moduleKey', name: 'module', component: WorkbenchView, props: true },
  ],
})

export default router
