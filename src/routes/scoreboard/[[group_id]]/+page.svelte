<script lang="ts">
	import ScoreboardTable from '#lib/ui/ScoreboardTable.svelte';

	let { data } = $props();
</script>

<div class="w-full h-full overflow-auto text-sm">
	{#if data.groups?.length > 0}
		<div class="flex flex-row gap-2 px-2 py-3 justify-center">
			Groups:
			{#if !data.mainScoreboardGroupId}
				<a class="hover:text-link" href="/scoreboard">All</a> |
			{/if}
			{#each data.groups as group, i (group.id)}
				{#if i != 0}
					|
				{/if}
				<div class="hover:text-link"><a href="/scoreboard/{group.id}">{group.name}</a></div>
			{/each}
		</div>
	{/if}

	<ScoreboardTable
		scoreboard={data.scoreboard}
		scoreboard_type={data.scoreboard_type}
		teams={data.teams}
		logos={data.logos}
		problems={data.problems}
		resolverSel={data.resolverSel}
		resolverPres={data.resolverPres} />
</div>
