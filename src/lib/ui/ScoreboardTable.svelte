<script lang="ts">
	import {
		timeToMin,
		type FileReference,
		type Problem,
		type ResolverPresentation,
		type ResolverSelection,
		type Scoreboard,
		type ScoreboardRow,
		type ScoreboardType,
		type Team
	} from '@icpctools/contest-api';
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

	interface Props {
		scoreboard: Scoreboard;
		scoreboard_type: ScoreboardType;
		// Teams and logos are in scoreboard row order.
		teams: (Team | undefined)[];
		logos: (FileReference[] | undefined)[];
		problems: Problem[];
		resolverSel?: ResolverSelection;
		resolverPres?: ResolverPresentation;
		autoScroll?: boolean;
	}

	let {
		scoreboard,
		scoreboard_type,
		teams,
		logos,
		problems,
		resolverSel,
		resolverPres,
		autoScroll = false
	}: Props = $props();

	// Derive a primitive so unrelated page updates don't restart the scroll.
	const resolverScroll = $derived(
		resolverPres?.presentation === 'scoreboard' ? resolverPres.scroll?.toString() : undefined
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
	const selectedTeamId = $derived(resolverSel?.team_ids?.[0]);

	$effect(() => {
		const teamId = selectedTeamId;
		if (teamId === undefined || !table) return;
		// wait for the DOM to update (e.g. new rows) before measuring
		tick().then(() => table?.scrollToRow(teamId, 2));
	});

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
					team: teams[index],
					logo: logos[index],
					onclick: () => gotoTeamId(row.team_id)
				})
			}
		];

		if (problems.length > 0) {
			cols.push(
				{
					title: 'Solved',
					shortTitle: 'Sol',
					hidden: scoreboard_type !== 'pass-fail',
					renderer: ScoreboardSolved,
					rendererProps: (row: ScoreboardRow) => ({
						score: row.score
					}),
					align: 'center'
				},
				{
					title: 'Penalty',
					shortTitle: 'Pen',
					hidden: scoreboard_type !== 'pass-fail',
					renderer: SimpleColumn,
					rendererProps: (row: ScoreboardRow) => ({
						object: timeToMin(row.score.total_time)
					}),
					align: 'center'
				},
				{
					title: 'Score',
					shortTitle: 'Scr',
					hidden: scoreboard_type !== 'score',
					renderer: SimpleColumn,
					rendererProps: (row: ScoreboardRow) => ({
						object: row.score.score ? row.score.score : ''
					}),
					align: 'center'
				}
			);
		}

		for (const problem of problems) {
			cols.push({
				id: problem.id,
				title: ProblemColumn,
				titleProps: {
					problem,
					onclick: () => gotoProblem(problem)
				},
				titleAlign: 'center',
				renderer: ScoreboardProblem,
				rendererProps: (row: ScoreboardRow) => ({
					scoreboard_type,
					rp: row.problems?.find((p) => p.problem_id === problem.id),
					problem
				}),
				align: 'stretch'
			});
		}

		return cols;
	});
</script>

<Table
	bind:this={table}
	kind="scoreboard"
	data={scoreboard.rows}
	{columns}
	keyProperty="team_id"
	animationSpeed={0.3}
	selected={resolverSel?.team_ids}
	selectedColumn={resolverSel?.problem_id}
	{autoScroll} />
