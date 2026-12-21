<script lang="ts">
	import { timeToMin, type ScoreboardRow } from '@icpctools/contest-api';
	import {
		Table,
		SimpleColumn,
		RankColumn,
		ScoreboardProblem,
		TeamColumn,
		ProblemColumn,
		ScoreboardSolved,
		type Column
	} from '@icpctools/contest-ui';
	import { gotoProblem, gotoTeamId } from '#lib/navigation.js';
	import { tick } from 'svelte';

	let { data } = $props();

	const selectedProblem = $derived(data.problems.find((problem) => problem.id === data.resolverSel?.problem_id));

	// Derive a primitive so unrelated page updates don't restart the scroll.
	const resolverScroll = $derived(
		data.resolverPres?.presentation === 'scoreboard' ? data.resolverPres.scroll?.toString() : undefined
	);
	let table = $state<ReturnType<typeof Table<ScoreboardRow>>>();

	$effect(() => {
		if (resolverScroll === 'true') {
			table?.scrollTo('top');
		} else if (resolverScroll === 'false') {
			table?.scrollTo('bottom');
		}
	});

	// scroll the selected team's row into view, a couple rows above the bottom of the screen
	// so that more of the scoreboard above it is visible
	const selectedTeamId = $derived(data.resolverSel?.team_ids?.[0]);

	$effect(() => {
		const teamId = selectedTeamId;
		if (teamId === undefined || !table) return;
		// wait for the DOM to update (e.g. new rows) before measuring
		tick().then(() => table?.scrollToRow(teamId, 2));
	});

	const scoreboard_type = () => data.scoreboard_type;
	const columns: Column<ScoreboardRow>[] = $derived.by(() => {
		const cols: Column<ScoreboardRow>[] = [
			{
				title: 'Rank',
				width: '50px',
				renderer: RankColumn,
				rendererProps: (row: ScoreboardRow) => ({ rank: row.rank }),
				align: 'center'
			},
			{
				title: 'Team',
				width: '3fr',
				renderer: TeamColumn,
				rendererProps: (row: ScoreboardRow, index: number) => ({
					team: data.teams[index],
					logo: data.logos[index],
					onclick: () => gotoTeamId(row.team_id)
				})
			}
		];

		if (data.problems.length > 0) {
			cols.push(
				{
					title: 'Solved',
					shortTitle: 'Sol',
					hidden: scoreboard_type() !== 'pass-fail',
					renderer: ScoreboardSolved,
					rendererProps: (row: ScoreboardRow) => ({
						score: row.score
					}),
					align: 'center'
				},
				{
					title: 'Penalty',
					shortTitle: 'Pen',
					hidden: scoreboard_type() !== 'pass-fail',
					renderer: SimpleColumn,
					rendererProps: (row: ScoreboardRow) => ({
						object: timeToMin(row.score.total_time)
					}),
					align: 'center'
				},
				{
					title: 'Score',
					shortTitle: 'Scr',
					hidden: scoreboard_type() !== 'score',
					renderer: SimpleColumn,
					rendererProps: (row: ScoreboardRow) => ({
						object: row.score.score ? row.score.score : ''
					}),
					align: 'center'
				}
			);
		}

		for (let i = 0; i < data.problems.length; i++) {
			cols.push({
				id: data.problems[i].id,
				title: ProblemColumn,
				titleProps: {
					problem: data.problems[i],
					onclick: () => gotoProblem(data.problems[i])
				},
				titleAlign: 'center',
				renderer: ScoreboardProblem,
				rendererProps: (row: ScoreboardRow) => ({
					scoreboard_type: data.scoreboard_type,
					rp: row.problems?.find((p) => p.problem_id == data.problems[i].id),
					problem: data.problems[i]
				}),
				align: 'stretch'
			});
		}

		return cols;
	});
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

	<Table
		bind:this={table}
		kind="scoreboard"
		data={data.scoreboard.rows}
		{columns}
		keyProperty="team_id"
		animationSpeed={0.3}
		selected={data.resolverSel?.team_ids}
		selectedColumn={selectedProblem?.id}></Table>
</div>
