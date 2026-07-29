import { formatFullDate, shiftISODate, todayISO } from "../dates";
import FoodItemRow from "./FoodItemRow";

const MEAL_ORDER = ["breakfast", "lunch", "dinner", "snack"];
const MEAL_LABELS = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  snack: "Snacks",
};

export default function MealBreakdown({ date, entries, onSelectDate, onUpdate, onDelete }) {
  const today = todayISO();
  const byMeal = MEAL_ORDER.map((meal) => ({
    meal,
    entries: entries.filter((e) => e.meal === meal),
  })).filter((g) => g.entries.length > 0);

  const dayTotal = entries.reduce((sum, e) => sum + e.calories, 0);
  const dayProtein = entries.reduce((sum, e) => sum + e.protein_g, 0);
  const dayCarbs = entries.reduce((sum, e) => sum + e.carbs_g, 0);
  const dayFat = entries.reduce((sum, e) => sum + e.fat_g, 0);

  return (
    <div className="card meal-breakdown">
      <div className="meal-breakdown__header">
        <div>
          <h2>Meals</h2>
          <div className="meal-breakdown__date-label">{formatFullDate(date)}</div>
        </div>
        <div className="meal-breakdown__total tabular">{Math.round(dayTotal)} kcal</div>
      </div>

      <div className="meal-breakdown__date-controls" aria-label="Choose a day to review and edit">
        <button
          type="button"
          className="button-secondary meal-breakdown__day-button"
          onClick={() => onSelectDate(shiftISODate(date, -1))}
          aria-label="View previous day"
        >
          ‹ Previous
        </button>
        <label className="meal-breakdown__date-picker">
          <span>Date</span>
          <input
            type="date"
            value={date}
            max={today}
            onChange={(event) => {
              if (event.target.value) onSelectDate(event.target.value);
            }}
          />
        </label>
        <button
          type="button"
          className="button-secondary meal-breakdown__day-button"
          onClick={() => onSelectDate(shiftISODate(date, 1))}
          disabled={date >= today}
          aria-label="View next day"
        >
          Next ›
        </button>
      </div>

      {entries.length > 0 && (
        <div className="meal-breakdown__day-macros">
          {Math.round(dayProtein)}g protein · {Math.round(dayCarbs)}g carbs ·{" "}
          {Math.round(dayFat)}g fat
        </div>
      )}

      {byMeal.length === 0 ? (
        <div className="today-summary__empty">No meals logged for this day</div>
      ) : (
        byMeal.map(({ meal, entries: mealEntries }) => {
          const mealTotal = mealEntries.reduce((sum, e) => sum + e.calories, 0);
          return (
            <div className="meal-group" key={meal}>
              <div className="meal-group__header">
                <span className="meal-group__name">{MEAL_LABELS[meal]}</span>
                <span className="meal-group__total tabular">{Math.round(mealTotal)} kcal</span>
              </div>
              <ul className="meal-group__items">
                {mealEntries.map((e) => (
                  <FoodItemRow key={e.id} entry={e} onUpdate={onUpdate} onDelete={onDelete} />
                ))}
              </ul>
            </div>
          );
        })
      )}
    </div>
  );
}
