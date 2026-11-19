<script lang="ts">
	import {
		JudgementUI,
		ProblemUI,
		SimpleColumn,
		ReactionColumn,
		Table,
		TeamColumn,
		SourceColumn,
		type Column
	} from '@icpctools/contest-ui';
	import ReactionModal from '#lib/ui/ReactionModal.svelte';
	import type { SubmissionData } from '../../../lib/submissionData.js';
	import { parseRelTime, timeToMin } from '@icpctools/contest-api';
	import SourceModal from '#lib/ui/SourceModal.svelte';
	import { gotoTeam } from '#lib/navigation.js';

	let { data } = $props();

	let sourceModal = $state<SourceModal>();
	let reactionModal = $state<ReactionModal>();

	const scoreboard_type = () => data.scoreboard_type;
	const hasLanguage = () => data.hasLanguage;
	const hasFiles = () => data.hasFiles;
	const hasReactions = () => data.hasReactions;
	const columns: Column<SubmissionData>[] = [
		{
			title: 'Time',
			renderer: SimpleColumn,
			rendererProps: (object: SubmissionData) => ({ object: timeToMin(object.time) }),
			comparator: (a, b): number => (parseRelTime(a.time) ?? 0) - (parseRelTime(b.time) ?? 0)
		},
		{
			title: 'Team',
			width: '3fr',
			renderer: TeamColumn,
			rendererProps: (object: SubmissionData) => ({
				team: object.team,
				logo: object.logo,
				onclick: () => gotoTeam(object.team)
			}),
			comparator: (a, b): number =>
				(a.team.display_name ?? a.team.name ?? 'a').localeCompare(b.team.display_name ?? b.team.name ?? 'a')
		},
		{
			title: 'Language',
			hidden: !hasLanguage(),
			renderer: SimpleColumn,
			rendererProps: (object: SubmissionData) => ({ object: object.language?.name }),
			comparator: (a, b): number => a.language?.name.localeCompare(b.language?.name)
		},
		{
			title: 'Judgement',
			renderer: JudgementUI,
			rendererProps: (object: SubmissionData) => ({ judgement: object.judgement, judgementType: object.judgementType }),
			comparator: (a, b): number => (a.judgementType?.name ?? 'a').localeCompare(b.judgementType?.name ?? 'a')
		},
		{
			title: 'Score',
			hidden: scoreboard_type() !== 'score',
			renderer: SimpleColumn,
			rendererProps: (object: SubmissionData) => ({
				object: object.judgement?.score
			}),
			align: 'center'
		},
		{
			title: 'Source Code',
			hidden: !hasFiles(),
			renderer: SourceColumn,
			rendererProps: (object: SubmissionData) => ({
				source: object.files,
				onclick: () => sourceModal?.openSource(object)
			})
		},
		{
			title: 'Reaction Video',
			hidden: !hasReactions(),
			renderer: ReactionColumn,
			rendererProps: (object: SubmissionData) => ({
				reaction: object.reaction,
				onclick: () => reactionModal?.openReaction(object)
			})
		}
	];
</script>

<div class="flex flex-col p-2 gap-1 h-full overflow-auto bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100">
	<div class="flex flex-col">
		<div class="text-xl">Problem</div>
		<div class="flex flex-row gap-x-2">
			<ProblemUI problem={data.problem} />
			{data.problem.name}
		</div>
	</div>

	{#if data.problem.color}
		<div class="flex flex-col">
			<div class="text-xl">Color</div>
			<div>{data.problem.color}</div>
		</div>
	{/if}

	<div class="flex flex-col">
		<div class="text-xl">
			Submissions {#if data.submissions?.length > 0}
				({data.submissions.length}){/if}
		</div>

		{#if data.submissions.length === 0}
			<div>None</div>
		{:else}
			<Table kind="submissions" data={data.submissions} {columns} defaultSortColumn="Time"></Table>
		{/if}
	</div>
</div>

<SourceModal bind:this={sourceModal} />

<ReactionModal bind:this={reactionModal} />
