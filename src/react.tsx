import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import {
	createBoard,
	type Board,
	type BoardOptions,
	type Tile,
} from "./index.js";

export type SplitFlapControls = Pick<Board, "mute" | "unlock">;
export type SplitFlapProps = BoardOptions & {
	width: number;
	height: number;
	label: string;
	tiles: Tile[];
	className?: string;
};

export const SplitFlap = forwardRef<SplitFlapControls, SplitFlapProps>(
	function SplitFlap(
		{ width, height, label, tiles, speed = 1, paintCase, className },
		ref,
	) {
		const canvas = useRef<HTMLCanvasElement>(null);
		const board = useRef<Board | null>(null);
		useImperativeHandle(
			ref,
			() => ({
				mute: (value) => board.current?.mute(value),
				unlock: () => board.current?.unlock(),
			}),
			[],
		);
		useEffect(() => {
			const display = createBoard(canvas.current!, { paintCase });
			board.current = display;
			return () => {
				display.destroy();
				board.current = null;
			};
		}, [width, height, paintCase]);
		useEffect(() => {
			board.current?.setSpeed(speed);
		}, [speed, width, height, paintCase]);
		useEffect(() => {
			board.current?.update(tiles);
		}, [tiles, width, height, paintCase]);
		return (
			<canvas
				ref={canvas}
				width={width}
				height={height}
				role="img"
				aria-label={label}
				className={className}
				style={{ width: "100%", height: "100%", objectFit: "contain" }}
			/>
		);
	},
);
