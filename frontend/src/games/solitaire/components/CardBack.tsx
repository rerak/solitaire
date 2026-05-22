type Props = {
  width: number;
  height: number;
  back: string;
  top?: number;
  highlighted?: boolean;
};

export function CardBack({ width, height, back, top = 0, highlighted }: Props) {
  return (
    <div
      className={`ds-card-back ${highlighted ? 'ds-card-back--hint' : ''}`.trim()}
      style={{ width, height, top, background: back }}
    />
  );
}
