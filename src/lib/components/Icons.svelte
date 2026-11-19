<script lang="ts">
	import HouseIcon from '@lucide/svelte/icons/house';
	import TrophyIcon from '@lucide/svelte/icons/trophy';
	import SmartphoneIcon from '@lucide/svelte/icons/smartphone';
	import RocketIcon from '@lucide/svelte/icons/rocket';
	import ChartNoAxesColumnIcon from '@lucide/svelte/icons/chart-no-axes-column';
	import CrownIcon from '@lucide/svelte/icons/crown';
	import SaveIcon from '@lucide/svelte/icons/save';
	import TrendingUpIcon from '@lucide/svelte/icons/trending-up';
	import GlobeIcon from '@lucide/svelte/icons/globe';
	import MoonIcon from '@lucide/svelte/icons/moon';
	import SunIcon from '@lucide/svelte/icons/sun';
	import CircleDotIcon from '@lucide/svelte/icons/circle-dot';
	import UsersIcon from '@lucide/svelte/icons/users';
	import CalendarIcon from '@lucide/svelte/icons/calendar';
	import InfoIcon from '@lucide/svelte/icons/info';
	import TriangleAlertIcon from '@lucide/svelte/icons/triangle-alert';
	import CheckIcon from '@lucide/svelte/icons/check';
	import XIcon from '@lucide/svelte/icons/x';
	import SettingsIcon from '@lucide/svelte/icons/settings';
	import CloudIcon from '@lucide/svelte/icons/cloud';
	import RefreshCwIcon from '@lucide/svelte/icons/refresh-cw';
	import SearchIcon from '@lucide/svelte/icons/search';
	import Trash2Icon from '@lucide/svelte/icons/trash-2';
	import UploadIcon from '@lucide/svelte/icons/upload';
	import SquarePenIcon from '@lucide/svelte/icons/square-pen';
	import AwardIcon from '@lucide/svelte/icons/award';
	import DownloadIcon from '@lucide/svelte/icons/download';
	import HistoryIcon from '@lucide/svelte/icons/history';
	import EyeIcon from '@lucide/svelte/icons/eye';
	import Undo2Icon from '@lucide/svelte/icons/undo-2';
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import ArrowUpRightIcon from '@lucide/svelte/icons/arrow-up-right';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import ChevronUpIcon from '@lucide/svelte/icons/chevron-up';
	import PlayIcon from '@lucide/svelte/icons/play';
	import PauseIcon from '@lucide/svelte/icons/pause';
	import ListIcon from '@lucide/svelte/icons/list';
	import LayoutGridIcon from '@lucide/svelte/icons/layout-grid';
	import CircleHelpIcon from '@lucide/svelte/icons/circle-help';
	import GripVerticalIcon from '@lucide/svelte/icons/grip-vertical';
	import MedalIcon from '@lucide/svelte/icons/medal';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import LoaderCircleIcon from '@lucide/svelte/icons/loader-circle';

	const icons = {
		home: HouseIcon,
		trophy: TrophyIcon,
		smartphone: SmartphoneIcon,
		rocket: RocketIcon,
		barchart: ChartNoAxesColumnIcon,
		crown: CrownIcon,
		save: SaveIcon,
		'trending-up': TrendingUpIcon,
		globe: GlobeIcon,
		moon: MoonIcon,
		sun: SunIcon,
		ball: CircleDotIcon,
		users: UsersIcon,
		calendar: CalendarIcon,
		info: InfoIcon,
		warning: TriangleAlertIcon,
		check: CheckIcon,
		x: XIcon,
		settings: SettingsIcon,
		cloud: CloudIcon,
		refresh: RefreshCwIcon,
		search: SearchIcon,
		trash: Trash2Icon,
		upload: UploadIcon,
		edit: SquarePenIcon,
		award: AwardIcon,
		download: DownloadIcon,
		history: HistoryIcon,
		eye: EyeIcon,
		undo: Undo2Icon,
		'arrow-right': ArrowRightIcon,
		'arrow-up-right': ArrowUpRightIcon,
		'chevron-down': ChevronDownIcon,
		'chevron-up': ChevronUpIcon,
		play: PlayIcon,
		pause: PauseIcon,
		list: ListIcon,
		grid: LayoutGridIcon,
		help: CircleHelpIcon,
		grip: GripVerticalIcon,
		medal: MedalIcon,
		plus: PlusIcon,
		loader: LoaderCircleIcon
	};

	type Props = {
		name: keyof typeof icons;
		size?: number | string;
		class?: string;
	};
	const { name, size = 24, class: className = '' }: Props = $props();
	const Icon = $derived(icons[name]);
</script>

<Icon
	{size}
	strokeWidth={2}
	class={`inline-block shrink-0 align-middle ${className}`}
	aria-hidden="true"
	focusable="false"
/>
