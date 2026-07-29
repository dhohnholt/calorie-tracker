import { useEffect, useState } from "react";
import { api } from "../api";
import { todayISO, inferMealFromTime } from "../dates";
import {
  OZ_TO_G,
  defaultQuantity,
  toGrams,
  scaledMacros,
  multiplyMacros,
  unitConversionFactor,
} from "../../../shared/nutritionScaling.js";
import MyFoodsPanel from "./MyFoodsPanel";

const RECENT_LIMIT = 8;

function foodSourceLabel(food) {
  if (food.dataType !== "Branded") return "USDA generic food";
  return food.brandOwner ? `Packaged/prepared · ${food.brandOwner}` : "Packaged/prepared product";
}

function foodLogName(food) {
  return food.dataType === "Branded" && food.brandOwner
    ? `${food.description} — ${food.brandOwner}`
    : food.description;
}

function dedupeByDescription(entries) {
  const seen = new Set();
  const deduped = [];
  for (const e of entries) {
    const key = e.description.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(e);
    if (deduped.length >= RECENT_LIMIT) break;
  }
  return deduped;
}

const MEALS = ["breakfast", "lunch", "dinner", "snack"];
const MEAL_LABELS = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snack" };

export default function QuickAddFood({ onAdded }) {
  const [mode, setMode] = useState("search");

  const [manualTitle, setManualTitle] = useState("");
  const [manualNotes, setManualNotes] = useState("");
  const [manualCalories, setManualCalories] = useState("");
  const [manualProtein, setManualProtein] = useState("");
  const [manualFiber, setManualFiber] = useState("");
  const [manualServings, setManualServings] = useState(1);
  const [manualSaving, setManualSaving] = useState(false);
  const [manualError, setManualError] = useState(null);

  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState(null);
  const [error, setError] = useState(null);

  const [selected, setSelected] = useState(null);
  const [amount, setAmount] = useState(100);
  const [unit, setUnit] = useState("g");
  const [servings, setServings] = useState(1);
  const [meal, setMeal] = useState(inferMealFromTime());
  const [date, setDate] = useState(todayISO());
  const [saving, setSaving] = useState(false);

  const [adjusting, setAdjusting] = useState(false);
  const [caloriesOverride, setCaloriesOverride] = useState("");
  const [proteinOverride, setProteinOverride] = useState("");
  const [carbsOverride, setCarbsOverride] = useState("");
  const [fatOverride, setFatOverride] = useState("");
  const [fiberOverride, setFiberOverride] = useState("");

  const [recentFoods, setRecentFoods] = useState([]);
  const [reAddingId, setReAddingId] = useState(null);
  const [myFoodsRefreshKey, setMyFoodsRefreshKey] = useState(0);
  const [savingToMyFoods, setSavingToMyFoods] = useState(false);
  const [myFoodsMessage, setMyFoodsMessage] = useState(null);

  async function loadRecent() {
    try {
      const entries = await api.getFoodEntries({});
      setRecentFoods(dedupeByDescription(entries));
    } catch {
      // recent foods are a nice-to-have; ignore failures
    }
  }

  useEffect(() => {
    loadRecent();
  }, []);

  async function handleQuickReLog(entry) {
    setReAddingId(entry.id);
    setError(null);
    try {
      const today = todayISO();
      await api.createFoodEntry({
        date: today,
        meal: inferMealFromTime(),
        description: entry.description,
        calories: entry.calories,
        protein_g: entry.protein_g,
        carbs_g: entry.carbs_g,
        fat_g: entry.fat_g,
        fiber_g: entry.fiber_g,
        sugar_g: entry.sugar_g,
        sodium_mg: entry.sodium_mg,
        items: entry.items || [],
      });
      onAdded(today);
      loadRecent();
    } catch (err) {
      setError(err.message);
    } finally {
      setReAddingId(null);
    }
  }

  async function handleSearch(e) {
    e?.preventDefault?.();
    if (!query.trim()) return;
    setSearching(true);
    setError(null);
    setSelected(null);
    try {
      const { foods } = await api.searchNutrition(query.trim());
      setResults(foods);
    } catch (err) {
      setError(err.message);
      setResults(null);
    } finally {
      setSearching(false);
    }
  }

  // Auto-search once there's enough text to be a meaningful query, so
  // results start appearing without waiting for an explicit submit.
  useEffect(() => {
    if (query.trim().length < 3) return;
    const timer = setTimeout(() => handleSearch(), 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  function handleSelect(food) {
    setSelected(food);
    setUnit("g");
    setAmount(defaultQuantity(food));
    setServings(1);
    setAdjusting(false);
  }

  function handleStartAdjusting() {
    setCaloriesOverride(String(preview.calories));
    setProteinOverride(String(preview.protein_g));
    setCarbsOverride(String(preview.carbs_g));
    setFatOverride(String(preview.fat_g));
    setFiberOverride(String(preview.fiber_g));
    setAdjusting(true);
  }

  function handleUnitChange(newUnit) {
    if (newUnit === unit) return;
    const grams = toGrams(amount, unit, unitConversionFactor(unit, selected));
    let converted;
    if (newUnit === "oz") converted = grams / OZ_TO_G;
    else if (newUnit === "g") converted = grams;
    else converted = grams / (unitConversionFactor(newUnit, selected) || 1);
    setAmount(Math.round(converted * 10) / 10);
    setUnit(newUnit);
  }

  async function handleAdd() {
    setSaving(true);
    setError(null);
    try {
      const grams = toGrams(amount, unit, unitConversionFactor(unit, selected));
      const computed = multiplyMacros(scaledMacros(selected, grams), servings);
      const macros = adjusting
        ? {
            ...computed,
            calories: Number(caloriesOverride) || 0,
            protein_g: Number(proteinOverride) || 0,
            carbs_g: Number(carbsOverride) || 0,
            fat_g: Number(fatOverride) || 0,
            fiber_g: Number(fiberOverride) || 0,
          }
        : computed;
      const qtyLabel = servings !== 1 ? `${amount}${unit} × ${servings}` : `${amount}${unit}`;
      const totalGrams = grams * servings;
      const logName = foodLogName(selected);
      await api.createFoodEntry({
        date,
        meal,
        description: `${logName} (${qtyLabel})`,
        ...macros,
        items: [{
          name: logName,
          qty: qtyLabel,
          grams: totalGrams,
          fdcId: selected.fdcId,
          calories: macros.calories,
        }],
      });
      setQuery("");
      setResults(null);
      setSelected(null);
      setAdjusting(false);
      onAdded(date);
      loadRecent();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  function selectedFoodPayload() {
    const grams = toGrams(amount, unit, unitConversionFactor(unit, selected));
    const computed = multiplyMacros(scaledMacros(selected, grams), servings);
    const macros = adjusting
      ? {
          ...computed,
          calories: Number(caloriesOverride) || 0,
          protein_g: Number(proteinOverride) || 0,
          carbs_g: Number(carbsOverride) || 0,
          fat_g: Number(fatOverride) || 0,
          fiber_g: Number(fiberOverride) || 0,
        }
      : computed;
    const qtyLabel = servings !== 1 ? `${amount}${unit} × ${servings}` : `${amount}${unit}`;
    return {
      name: foodLogName(selected),
      notes: null,
      serving_label: qtyLabel,
      ...macros,
    };
  }

  async function saveSelectedToMyFoods() {
    setSavingToMyFoods(true);
    setError(null);
    setMyFoodsMessage(null);
    try {
      await api.createMyFood(selectedFoodPayload());
      setMyFoodsRefreshKey((key) => key + 1);
      setMyFoodsMessage("Saved to My Food");
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingToMyFoods(false);
    }
  }

  async function saveManualToMyFoods() {
    setManualError(null);
    setMyFoodsMessage(null);
    if (!manualTitle.trim()) {
      setManualError("Enter a title first");
      return;
    }
    if (!manualCalories || Number(manualCalories) <= 0) {
      setManualError("Enter a calorie count first");
      return;
    }
    setSavingToMyFoods(true);
    try {
      await api.createMyFood({
        name: manualTitle.trim(),
        notes: manualNotes.trim() || null,
        serving_label: "1 serving",
        calories: Number(manualCalories) || 0,
        protein_g: Number(manualProtein) || 0,
        fiber_g: Number(manualFiber) || 0,
      });
      setMyFoodsRefreshKey((key) => key + 1);
      setMyFoodsMessage("Saved to My Food");
    } catch (err) {
      setManualError(err.message);
    } finally {
      setSavingToMyFoods(false);
    }
  }

  async function handleManualAdd() {
    setManualError(null);
    if (!manualTitle.trim()) {
      setManualError("Enter a title first");
      return;
    }
    if (!manualCalories || Number(manualCalories) <= 0) {
      setManualError("Enter a calorie count first");
      return;
    }
    setManualSaving(true);
    try {
      await api.createFoodEntry({
        date,
        meal,
        description:
          manualServings !== 1 ? `${manualTitle.trim()} (× ${manualServings})` : manualTitle.trim(),
        notes: manualNotes.trim() || null,
        calories: (Number(manualCalories) || 0) * manualServings,
        protein_g: (Number(manualProtein) || 0) * manualServings,
        fiber_g: (Number(manualFiber) || 0) * manualServings,
      });
      setManualTitle("");
      setManualNotes("");
      setManualCalories("");
      setManualProtein("");
      setManualFiber("");
      setManualServings(1);
      onAdded(date);
      loadRecent();
    } catch (err) {
      setManualError(err.message);
    } finally {
      setManualSaving(false);
    }
  }

  const preview = selected
    ? multiplyMacros(
        scaledMacros(selected, toGrams(amount, unit, unitConversionFactor(unit, selected))),
        servings
      )
    : null;

  return (
    <div className="card quick-add">
      <div className="card__header">
        <h2>Log food</h2>
      </div>

      <div className="unit-toggle quick-add__mode-toggle">
        <button
          type="button"
          className={mode === "search" ? "unit-toggle__option unit-toggle__option--active" : "unit-toggle__option"}
          onClick={() => setMode("search")}
        >
          Search
        </button>
        <button
          type="button"
          className={mode === "manual" ? "unit-toggle__option unit-toggle__option--active" : "unit-toggle__option"}
          onClick={() => setMode("manual")}
        >
          Manual entry
        </button>
        <button
          type="button"
          className={mode === "my-food" ? "unit-toggle__option unit-toggle__option--active" : "unit-toggle__option"}
          onClick={() => {
            setMode("my-food");
            setMyFoodsMessage(null);
          }}
        >
          My Food
        </button>
      </div>

      {mode === "manual" && (
        <div className="quick-add__manual">
          <input
            type="text"
            placeholder="Title (e.g. Leftover pasta)"
            value={manualTitle}
            onChange={(e) => setManualTitle(e.target.value)}
            className="quick-add__manual-title"
          />
          <textarea
            placeholder="Description (optional)"
            value={manualNotes}
            onChange={(e) => setManualNotes(e.target.value)}
            className="quick-add__manual-notes"
            rows={2}
          />
          <div className="quick-add__fields">
            <label>
              Calories
              <input
                type="number"
                min="0"
                value={manualCalories}
                onChange={(e) => setManualCalories(e.target.value)}
              />
            </label>
            <label>
              Protein (g, optional)
              <input
                type="number"
                min="0"
                value={manualProtein}
                onChange={(e) => setManualProtein(e.target.value)}
              />
            </label>
            <label>
              Fiber (g, optional)
              <input
                type="number"
                min="0"
                value={manualFiber}
                onChange={(e) => setManualFiber(e.target.value)}
              />
            </label>
            <label>
              Servings
              <input
                type="number"
                min="0"
                step="0.5"
                value={manualServings}
                onChange={(e) => setManualServings(Number(e.target.value) || 0)}
              />
            </label>
            <label>
              Meal
              <select value={meal} onChange={(e) => setMeal(e.target.value)}>
                {MEALS.map((m) => (
                  <option key={m} value={m}>
                    {MEAL_LABELS[m]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Date
              <input
                type="date"
                value={date}
                max={todayISO()}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
          </div>

          {manualServings !== 1 && manualCalories ? (
            <div className="quick-add__preview tabular">
              Total: {Math.round((Number(manualCalories) || 0) * manualServings)} kcal for {manualServings}{" "}
              servings
            </div>
          ) : null}

          {manualError && <div className="quick-add__error">{manualError}</div>}
          {myFoodsMessage && <div className="my-food__message">{myFoodsMessage}</div>}

          <div className="modal-actions">
            <button
              type="button"
              className="button-secondary"
              onClick={saveManualToMyFoods}
              disabled={savingToMyFoods}
            >
              {savingToMyFoods ? "Saving…" : "Save to My Food"}
            </button>
            <button
              type="button"
              className="button-primary"
              onClick={handleManualAdd}
              disabled={manualSaving}
            >
              {manualSaving ? "Adding…" : "Add to log"}
            </button>
          </div>
        </div>
      )}

      {mode === "search" && (
      <>
      <form className="quick-add__search" onSubmit={handleSearch}>
        <input
          type="text"
          placeholder="What did you eat? e.g. banana, grilled chicken breast…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button type="submit" className="button-primary" disabled={searching}>
          {searching ? "Searching…" : "Search"}
        </button>
      </form>

      {error && <div className="quick-add__error">{error}</div>}

      {!results && !selected && recentFoods.length > 0 && (
        <div className="quick-add__recent">
          <div className="quick-add__recent-label">Recent</div>
          <div className="quick-add__recent-chips">
            {recentFoods.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className="quick-add__recent-chip"
                disabled={reAddingId !== null}
                onClick={() => handleQuickReLog(entry)}
                title={`Re-log ${entry.description}`}
              >
                <span className="quick-add__recent-chip-desc">
                  {reAddingId === entry.id ? "Adding…" : entry.description}
                </span>
                <span className="quick-add__recent-chip-cals tabular">
                  {Math.round(entry.calories)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {results && !selected && (
        <ul className="quick-add__results">
          {results.length === 0 && (
            <li className="quick-add__empty">
              No matches found
              <button
                type="button"
                className="quick-add__adjust-link"
                onClick={() => {
                  setQuery("");
                  setResults(null);
                  setError(null);
                }}
              >
                Clear search
              </button>
            </li>
          )}
          {results.map((food) => {
            const grams = defaultQuantity(food);
            const cals = scaledMacros(food, grams).calories;
            return (
              <li key={food.fdcId}>
                <button className="quick-add__result" onClick={() => handleSelect(food)}>
                  <span className="quick-add__result-copy">
                    <span className="quick-add__result-desc">{food.description}</span>
                    <span className="quick-add__result-source">{foodSourceLabel(food)}</span>
                  </span>
                  <span className="quick-add__result-cals tabular">
                    {cals} kcal ({grams}g)
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {selected && (
        <div className="quick-add__detail">
          <div className="quick-add__detail-desc">{selected.description}</div>
          <div className="quick-add__detail-source">{foodSourceLabel(selected)}</div>

          <div className="quick-add__fields">
            <label>
              Amount
              <div className="quick-add__amount">
                <input
                  type="number"
                  min="0"
                  step={unit === "g" ? "1" : "0.1"}
                  value={amount}
                  onChange={(e) => setAmount(Number(e.target.value) || 0)}
                />
                <div className="unit-toggle">
                  <button
                    type="button"
                    className={unit === "g" ? "unit-toggle__option unit-toggle__option--active" : "unit-toggle__option"}
                    onClick={() => handleUnitChange("g")}
                  >
                    g
                  </button>
                  <button
                    type="button"
                    className={unit === "oz" ? "unit-toggle__option unit-toggle__option--active" : "unit-toggle__option"}
                    onClick={() => handleUnitChange("oz")}
                  >
                    oz
                  </button>
                  {selected.gramsPerTbsp ? (
                    <button
                      type="button"
                      className={
                        unit === "tbsp" ? "unit-toggle__option unit-toggle__option--active" : "unit-toggle__option"
                      }
                      onClick={() => handleUnitChange("tbsp")}
                      title={`${selected.gramsPerTbsp}g per tablespoon for this food`}
                    >
                      tbsp
                    </button>
                  ) : null}
                  {selected.countUnit ? (
                    <button
                      type="button"
                      className={
                        unit === selected.countUnit.label
                          ? "unit-toggle__option unit-toggle__option--active"
                          : "unit-toggle__option"
                      }
                      onClick={() => handleUnitChange(selected.countUnit.label)}
                      title={`${selected.countUnit.gramsPerUnit}g per ${selected.countUnit.label} for this food`}
                    >
                      {selected.countUnit.label}
                    </button>
                  ) : null}
                </div>
              </div>
            </label>
            <label>
              Servings
              <input
                type="number"
                min="0"
                step="0.5"
                value={servings}
                onChange={(e) => setServings(Number(e.target.value) || 0)}
              />
            </label>
            <label>
              Meal
              <select value={meal} onChange={(e) => setMeal(e.target.value)}>
                {MEALS.map((m) => (
                  <option key={m} value={m}>
                    {MEAL_LABELS[m]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Date
              <input
                type="date"
                value={date}
                max={todayISO()}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
          </div>

          {preview && !adjusting && (
            <div className="quick-add__preview-row">
              <div className="quick-add__preview tabular">
                {preview.calories} kcal · {preview.protein_g}g protein · {preview.carbs_g}g carbs ·{" "}
                {preview.fat_g}g fat
              </div>
              <button type="button" className="quick-add__adjust-link" onClick={handleStartAdjusting}>
                Adjust
              </button>
            </div>
          )}

          {preview && adjusting && (
            <div className="quick-add__adjust">
              <div className="quick-add__adjust-hint">
                Not matching the package? Fix the numbers here.
              </div>
              <div className="quick-add__fields">
                <label>
                  Calories
                  <input
                    type="number"
                    min="0"
                    value={caloriesOverride}
                    onChange={(e) => setCaloriesOverride(e.target.value)}
                  />
                </label>
                <label>
                  Protein (g)
                  <input
                    type="number"
                    min="0"
                    value={proteinOverride}
                    onChange={(e) => setProteinOverride(e.target.value)}
                  />
                </label>
                <label>
                  Carbs (g)
                  <input
                    type="number"
                    min="0"
                    value={carbsOverride}
                    onChange={(e) => setCarbsOverride(e.target.value)}
                  />
                </label>
                <label>
                  Fat (g)
                  <input
                    type="number"
                    min="0"
                    value={fatOverride}
                    onChange={(e) => setFatOverride(e.target.value)}
                  />
                </label>
                <label>
                  Fiber (g)
                  <input
                    type="number"
                    min="0"
                    value={fiberOverride}
                    onChange={(e) => setFiberOverride(e.target.value)}
                  />
                </label>
              </div>
              <button type="button" className="quick-add__adjust-link" onClick={() => setAdjusting(false)}>
                Reset to calculated
              </button>
            </div>
          )}

          {myFoodsMessage && <div className="my-food__message">{myFoodsMessage}</div>}

          <div className="modal-actions">
            <button
              type="button"
              className="button-secondary"
              onClick={() => {
                setSelected(null);
              }}
            >
              Back
            </button>
            <button
              type="button"
              className="button-secondary"
              onClick={saveSelectedToMyFoods}
              disabled={savingToMyFoods}
            >
              {savingToMyFoods ? "Saving…" : "Save to My Food"}
            </button>
            <button type="button" className="button-primary" onClick={handleAdd} disabled={saving}>
              {saving ? "Adding…" : "Add to log"}
            </button>
          </div>
        </div>
      )}
      </>
      )}

      {mode === "my-food" && (
        <MyFoodsPanel
          refreshKey={myFoodsRefreshKey}
          meal={meal}
          date={date}
          onMealChange={setMeal}
          onDateChange={setDate}
          onAdded={(loggedDate) => {
            onAdded(loggedDate);
            loadRecent();
          }}
        />
      )}
    </div>
  );
}
