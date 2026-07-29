import { useEffect, useState } from "react";
import { api } from "../api";
import { todayISO } from "../dates";

const NUTRIENTS = [
  ["calories", "Calories"],
  ["protein_g", "Protein (g)"],
  ["carbs_g", "Carbs (g)"],
  ["fat_g", "Fat (g)"],
  ["fiber_g", "Fiber (g)"],
  ["sugar_g", "Sugar (g)"],
  ["sodium_mg", "Sodium (mg)"],
];

function editableFood(food) {
  return {
    ...food,
    name: food.name ?? "",
    notes: food.notes ?? "",
    serving_label: food.serving_label ?? "1 serving",
    ...Object.fromEntries(NUTRIENTS.map(([field]) => [field, String(food[field] ?? 0)])),
  };
}

function foodPayload(food) {
  return {
    name: food.name.trim(),
    notes: food.notes.trim() || null,
    serving_label: food.serving_label.trim() || "1 serving",
    ...Object.fromEntries(NUTRIENTS.map(([field]) => [field, Number(food[field]) || 0])),
  };
}

export default function MyFoodsPanel({ refreshKey, meal, date, onMealChange, onDateChange, onAdded }) {
  const [foods, setFoods] = useState([]);
  const [selected, setSelected] = useState(null);
  const [servings, setServings] = useState(1);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState(null);
  const [message, setMessage] = useState(null);

  async function loadFoods(keepSelectedId) {
    try {
      const nextFoods = await api.getMyFoods();
      setFoods(nextFoods);
      if (keepSelectedId) {
        const nextSelected = nextFoods.find((food) => food.id === keepSelectedId);
        setSelected(nextSelected ? editableFood(nextSelected) : null);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadFoods(selected?.id);
    // A successful save in another mode increments refreshKey.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey]);

  function selectFood(food) {
    setSelected(editableFood(food));
    setServings(1);
    setError(null);
    setMessage(null);
  }

  function updateField(field, value) {
    setSelected((current) => ({ ...current, [field]: value }));
  }

  async function saveChanges() {
    if (!selected.name.trim()) {
      setError("Enter a name first");
      return;
    }
    setWorking(true);
    setError(null);
    setMessage(null);
    try {
      const updated = await api.updateMyFood(selected.id, foodPayload(selected));
      setSelected(editableFood(updated));
      await loadFoods(updated.id);
      setMessage("Changes saved");
    } catch (err) {
      setError(err.message);
    } finally {
      setWorking(false);
    }
  }

  async function addToLog() {
    if (!selected.name.trim()) {
      setError("Enter a name first");
      return;
    }
    if (servings <= 0) {
      setError("Servings must be greater than zero");
      return;
    }
    setWorking(true);
    setError(null);
    setMessage(null);
    try {
      const food = foodPayload(selected);
      const quantity = servings === 1
        ? food.serving_label
        : `${food.serving_label} × ${servings}`;
      await api.createFoodEntry({
        date,
        meal,
        description: `${food.name} (${quantity})`,
        notes: food.notes,
        ...Object.fromEntries(
          NUTRIENTS.map(([field]) => [field, food[field] * servings])
        ),
        items: [{ name: food.name, qty: quantity, calories: food.calories * servings }],
      });
      setMessage("Added to log");
      onAdded(date);
    } catch (err) {
      setError(err.message);
    } finally {
      setWorking(false);
    }
  }

  async function deleteFood() {
    if (!window.confirm(`Remove “${selected.name}” from My Food?`)) return;
    setWorking(true);
    setError(null);
    try {
      await api.deleteMyFood(selected.id);
      setSelected(null);
      setMessage(null);
      await loadFoods();
    } catch (err) {
      setError(err.message);
    } finally {
      setWorking(false);
    }
  }

  if (loading) return <div className="quick-add__empty">Loading My Food…</div>;

  if (selected) {
    return (
      <div className="quick-add__detail my-food__editor">
        <div className="quick-add__fields">
          <label className="my-food__wide">
            Name
            <input value={selected.name} onChange={(e) => updateField("name", e.target.value)} />
          </label>
          <label className="my-food__wide">
            Description
            <textarea
              rows={2}
              value={selected.notes}
              onChange={(e) => updateField("notes", e.target.value)}
            />
          </label>
          <label>
            Serving label
            <input
              value={selected.serving_label}
              placeholder="e.g. 1 bar, 100g"
              onChange={(e) => updateField("serving_label", e.target.value)}
            />
          </label>
          {NUTRIENTS.map(([field, label]) => (
            <label key={field}>
              {label}
              <input
                type="number"
                min="0"
                step="any"
                value={selected[field]}
                onChange={(e) => updateField(field, e.target.value)}
              />
            </label>
          ))}
          <label>
            Servings to log
            <input
              type="number"
              min="0.1"
              step="0.5"
              value={servings}
              onChange={(e) => setServings(Number(e.target.value) || 0)}
            />
          </label>
          <label>
            Meal
            <select value={meal} onChange={(e) => onMealChange(e.target.value)}>
              <option value="breakfast">Breakfast</option>
              <option value="lunch">Lunch</option>
              <option value="dinner">Dinner</option>
              <option value="snack">Snack</option>
            </select>
          </label>
          <label>
            Date
            <input
              type="date"
              value={date}
              max={todayISO()}
              onChange={(e) => onDateChange(e.target.value)}
            />
          </label>
        </div>

        {error && <div className="quick-add__error">{error}</div>}
        {message && <div className="my-food__message">{message}</div>}

        <div className="modal-actions my-food__actions">
          <button type="button" className="button-secondary" onClick={() => setSelected(null)}>
            Back
          </button>
          <button type="button" className="button-secondary my-food__remove" onClick={deleteFood} disabled={working}>
            Remove
          </button>
          <button type="button" className="button-secondary" onClick={saveChanges} disabled={working}>
            Save changes
          </button>
          <button type="button" className="button-primary" onClick={addToLog} disabled={working}>
            {working ? "Working…" : "Add to log"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="my-food">
      {error && <div className="quick-add__error">{error}</div>}
      {foods.length === 0 ? (
        <div className="quick-add__empty">
          No saved foods yet. Save one from Search or Manual entry and it will appear here.
        </div>
      ) : (
        <ul className="quick-add__results my-food__list">
          {foods.map((food) => (
            <li key={food.id}>
              <button type="button" className="quick-add__result" onClick={() => selectFood(food)}>
                <span className="quick-add__result-copy">
                  <span className="quick-add__result-desc">{food.name}</span>
                  <span className="quick-add__result-source">{food.serving_label}</span>
                </span>
                <span className="quick-add__result-cals tabular">
                  {Math.round(food.calories)} kcal
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
