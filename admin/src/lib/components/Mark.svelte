<!-- Il marchio Bookshelf, lo stesso della favicon, del sito e dell'app: il dorso sullo scaffale, con il segnalibro. -->
<script lang="ts">
	let { size }: { size: number } = $props();
</script>

<svg viewBox="0 0 96 96" width={size} height={size} aria-hidden="true">
	<path class="ink" d="M0 0h18v96H0zM28 78h68v18H28z" />
	<path class="bookmark" d="M28 60h8v8h-8z" />
</svg>

<style>
	svg {
		display: block;
		flex: none;
	}

	.ink {
		fill: light-dark(#201e1d, #efe8d8);
	}

	.bookmark {
		fill: light-dark(#a85334, #d98a6a);
	}
</style>
