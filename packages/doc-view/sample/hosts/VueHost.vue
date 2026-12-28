<script setup lang="ts">
import type { HostProps } from "./host";

defineProps<HostProps>();
</script>

<template>
  <doc-view
    :doc="doc"
    :annotations="annotations"
    :activeMark="activeMark"
    :theme="theme"
    @docrender="onRender"
    @doclink="onLink"
    @docselect="onSelect"
    @docmark="onMark"
  />
</template>
