<script setup>
import { useRoute } from 'vue-router';

const route = useRoute();
</script>

<template>
  <nav v-if="route.meta.breadcrumbs?.length" class="breadcrumb" aria-label="面包屑导航">
    <ol>
      <li v-for="(item, index) in route.meta.breadcrumbs" :key="item.title">
        <router-link v-if="item.path && index < route.meta.breadcrumbs.length - 1" :to="item.path" :aria-label="`返回${item.title}`">{{ item.title }}</router-link>
        <span v-else aria-current="page">{{ item.title }}</span>
        <span v-if="index < route.meta.breadcrumbs.length - 1" class="separator" aria-hidden="true">/</span>
      </li>
    </ol>
  </nav>
</template>

<style scoped>
.breadcrumb { margin-bottom: 22px; }
ol { display: flex; flex-wrap: wrap; gap: 8px; padding: 0; margin: 0; list-style: none; }
li { display: inline-flex; align-items: center; gap: 8px; color: var(--text-secondary); font-size: 0.9rem; }
a { text-decoration: underline; text-underline-offset: 3px; }
.separator { color: var(--text-secondary); }
</style>
