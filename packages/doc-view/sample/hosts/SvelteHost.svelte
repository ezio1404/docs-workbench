<script lang="ts">
  import type { HostProps } from "./host";

  let { doc, annotations, activeMark, theme, onRender, onLink, onSelect, onMark }: HostProps = $props();
</script>

<doc-view
  {doc}
  {annotations}
  {activeMark}
  {theme}
  ondocrender={onRender}
  ondoclink={onLink}
  ondocselect={onSelect}
  ondocmark={onMark}
></doc-view>
