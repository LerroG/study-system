import type { MoveDirection } from "../utils/order";

interface OrderButtonsProps {
  label: string;
  index: number;
  count: number;
  onMove: (direction: MoveDirection) => void;
}

function OrderButtons({ label, index, count, onMove }: OrderButtonsProps) {
  return (
    <div className="order-buttons">
      <button className="subject-button" type="button" disabled={index === 0}
        aria-label={`Переместить ${label} вверх`} onClick={() => onMove("up")}>↑</button>
      <button className="subject-button" type="button" disabled={index === count - 1}
        aria-label={`Переместить ${label} вниз`} onClick={() => onMove("down")}>↓</button>
    </div>
  );
}

export default OrderButtons;
