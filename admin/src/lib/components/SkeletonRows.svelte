<!-- Le righe grigie mentre arriva la tabella nuova. -->
<script lang="ts">
	import { CASCADE_STEP_MS } from '#lib/motion.ts';
</script>

{#each { length: 6 }, index (index)}
	<div class="card skeleton-row" aria-hidden="true" style:animation-delay="{index * CASCADE_STEP_MS}ms">
		<span class="spine-placeholder"></span>
		<span class="skeleton-lines">
			<span class="placeholder" style:width="60%"></span>
			<span class="placeholder" style:width="35%"></span>
		</span>
	</div>
{/each}
