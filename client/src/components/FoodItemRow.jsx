import { useState } from "react";
import { todayISO } from "../dates";
import { api } from "../api";
import {
  foodEntryGrams,
  rescaleFoodEntryNutrition,
} from "../../../shared/foodEntryScaling.js";

const MEALS = ["breakfast", "lunch", "dinner", "snack"];
const MEAL_LABELS = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snack" };

export default function FoodItemRow({ entry, onUpdate, onDelete }) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingToMyFoods, setSavingToMyFoods] = useState(false);
  const [actionError, setActionError] = useState(null);
  const [actionMessage, setActionMessage] = useState(null);
  const [form, setForm] = useState(null);

  function startEdit() {
    const amountGrams = foodEntryGrams(entry);
    setForm({
      description: entry.description,
      notes: entry.notes || "",
      calories: entry.calories,
      protein_g: entry.protein_g,
      carbs_g: entry.carbs_g,
      fat_g: entry.fat_g,
      meal: entry.meal,
      date: entry.date,
      amount_grams: amountGrams == null ? "" : String(Math.round(amountGrams * 10) / 10),
    });
    setActionError(null);
    setActionMessage(null);
    setEditing(true);
  }

  function updateField(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
    setActionError(null);
    setActionMessage(null);
  }

  function currentNutrition() {
    const previousGrams = foodEntryGrams(entry);
    const nextGrams = Number(form.amount_grams);
    const gramsChanged =
      previousGrams != null &&
      nextGrams > 0 &&
      Math.abs(nextGrams - previousGrams) > 0.0001;

    return {
      previousGrams,
      nextGrams,
      gramsChanged,
      nutrition: gramsChanged
        ? rescaleFoodEntryNutrition(entry, previousGrams, nextGrams)
        : {
            calories: Number(form.calories) || 0,
            protein_g: Number(form.protein_g) || 0,
            carbs_g: Number(form.carbs_g) || 0,
            fat_g: Number(form.fat_g) || 0,
            fiber_g: Number(entry.fiber_g) || 0,
            sugar_g: Number(entry.sugar_g) || 0,
            sodium_mg: Number(entry.sodium_mg) || 0,
          },
    };
  }

  async function handleSave() {
    setSaving(true);
    setActionError(null);
    try {
      const { nextGrams, gramsChanged, nutrition } = currentNutrition();
      const firstItem = entry.items?.[0];

      await onUpdate(entry.id, {
        ...form,
        amount_grams: undefined,
        notes: form.notes.trim() || null,
        ...nutrition,
        ...(gramsChanged && firstItem
          ? {
              description: `${firstItem.name} (${Math.round(nextGrams * 10) / 10}g)`,
              items: [{
                ...firstItem,
                qty: `${Math.round(nextGrams * 10) / 10}g`,
                grams: nextGrams,
                calories: nutrition.calories,
              }],
            }
          : {}),
      });
      setEditing(false);
    } catch (error) {
      setActionError(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveToMyFoods() {
    if (!form.description.trim()) {
      setActionError("Enter a food name first");
      return;
    }

    setSavingToMyFoods(true);
    setActionError(null);
    setActionMessage(null);
    try {
      const { nextGrams, gramsChanged, nutrition } = currentNutrition();
      const firstItem = entry.items?.[0];
      const generatedDescription =
        firstItem?.name && entry.description.startsWith(`${firstItem.name} (`);
      const name =
        generatedDescription && form.description === entry.description
          ? firstItem.name
          : form.description.trim();
      const servingLabel = gramsChanged
        ? `${Math.round(nextGrams * 10) / 10}g`
        : firstItem?.qty || (nextGrams > 0 ? `${nextGrams}g` : "1 serving");

      await api.createMyFood({
        name,
        notes: form.notes.trim() || null,
        serving_label: servingLabel,
        ...nutrition,
      });
      setActionMessage("Saved to My Food");
    } catch (error) {
      setActionError(error.message);
    } finally {
      setSavingToMyFoods(false);
    }
  }

  if (editing) {
    return (
      <li className="food-item food-item--editing">
        <input
          className="food-item__edit-desc"
          type="text"
          value={form.description}
          onChange={(e) => updateField("description", e.target.value)}
        />
        <textarea
          className="food-item__edit-notes"
          placeholder="Description (optional)"
          value={form.notes}
          onChange={(e) => updateField("notes", e.target.value)}
          rows={2}
        />
        <div className="food-item__edit-row">
          {foodEntryGrams(entry) != null && (
            <label>
              Amount (g)
              <input
                type="number"
                min="0.1"
                step="0.1"
                value={form.amount_grams}
                onChange={(e) => updateField("amount_grams", e.target.value)}
              />
            </label>
          )}
          <label>
            Calories
            <input
              type="number"
              value={form.calories}
              onChange={(e) => updateField("calories", e.target.value)}
            />
          </label>
          <label>
            Protein (g)
            <input
              type="number"
              value={form.protein_g}
              onChange={(e) => updateField("protein_g", e.target.value)}
            />
          </label>
          <label>
            Carbs (g)
            <input
              type="number"
              value={form.carbs_g}
              onChange={(e) => updateField("carbs_g", e.target.value)}
            />
          </label>
          <label>
            Fat (g)
            <input
              type="number"
              value={form.fat_g}
              onChange={(e) => updateField("fat_g", e.target.value)}
            />
          </label>
          <label>
            Meal
            <select value={form.meal} onChange={(e) => updateField("meal", e.target.value)}>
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
              value={form.date}
              max={todayISO()}
              onChange={(e) => updateField("date", e.target.value)}
            />
          </label>
        </div>
        {actionError && <div className="food-item__edit-error">{actionError}</div>}
        {actionMessage && <div className="food-item__edit-message">{actionMessage}</div>}
        <div className="modal-actions">
          <button type="button" className="button-secondary" onClick={() => setEditing(false)}>
            Cancel
          </button>
          <button
            type="button"
            className="button-secondary"
            onClick={handleSaveToMyFoods}
            disabled={saving || savingToMyFoods}
          >
            {savingToMyFoods ? "Saving…" : "Save to My Food"}
          </button>
          <button
            type="button"
            className="button-primary"
            onClick={handleSave}
            disabled={saving || savingToMyFoods}
          >
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </li>
    );
  }

  return (
    <li className="food-item">
      <div className="food-item__main">
        <div className="food-item__desc">{entry.description}</div>
        {entry.notes && <div className="food-item__notes">{entry.notes}</div>}
        <div className="food-item__macros">
          {Math.round(entry.protein_g)}g protein · {Math.round(entry.carbs_g)}g carbs ·{" "}
          {Math.round(entry.fat_g)}g fat
        </div>
      </div>
      <div className="food-item__cals tabular">{Math.round(entry.calories)}</div>
      <button
        className="icon-button icon-button--edit"
        onClick={startEdit}
        aria-label={`Edit ${entry.description}`}
        title="Edit entry"
      >
        ✎
      </button>
      <button
        className="icon-button"
        onClick={() => onDelete(entry.id)}
        aria-label={`Delete ${entry.description}`}
        title="Delete entry"
      >
        ×
      </button>
    </li>
  );
}
