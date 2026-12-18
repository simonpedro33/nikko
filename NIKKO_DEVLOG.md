# Nikko — Devlog & Cuaderno de Aprendizaje (`Pair-Learning`)

> **Propósito:** Registro vivo y sencillo de cada cambio técnico en `nikko`, explicado paso a paso como tutorial práctico para aprender arquitectura de agentes sin quedarse ciego al código.

---

## Entrada 01 — `2026-12-16` · Parche de determinismo y filtro de ediciones vencidas (`v0.2 Exit Gate PASS`)

### 1. ¿Qué fallo real descubrimos al probar con 5 webs?
Al correr `npm.cmd run nikko -- --eval --limit 5` aparecieron dos grietas clásicas de los agentes con LLM:

1. **Grieta en C Minds (`Scale-up Program 2024-25`):**  
   El validador solo comparaba fechas exactas (`YYYY-MM-DD`). Como el LLM no vio un día exacto de cierre, puso `deadline_iso: null` (`Por confirmar`) y dejó pasar un programa de `2024-25` estando en `2026`.
2. **Grieta en Fundación Vía Libre (no-determinismo):**  
   En la primera corrida el LLM vio la fecha `2026-11-16` y nuestro validador la descartó. En la segunda corrida, con la misma web, el LLM omitió la fecha y la dejó pasar. ¿Por qué? Porque `temperature` estaba en `0.1` (un poco de aleatoriedad al elegir palabras).

### 2. ¿Qué tocamos exactamente en el código? (2 archivos, 3 cambios quirúrgicos)

* **`src/validator.ts` — Nueva función `extractMaxMentionedYear(text)` + Regla 4:**  
  Usamos expresiones regulares (*regex*) para buscar años `20xx` dentro del título y la fecha textual (incluyendo rangos como `2024-25` o `2024/2025`). Si no hay una fecha futura explícita y el año más alto mencionado es menor al año UTC actual (`2025 < 2026`), el código descarta la oportunidad automáticamente sin preguntarle al LLM.
* **`src/validator.ts` — Contrato JSON (`JSON_OUTPUT_CONTRACT`):**  
  Reforzamos la instrucción del campo `deadline_iso` para exigirle al modelo extraer **cualquier** fecha visible de evento o cierre, aunque ya haya pasado, para que el filtro en TypeScript sea quien decida.
* **`src/index.ts` (línea 207) — `temperature: 0.1` → `temperature: 0`:**  
  Bajamos la temperatura de Ollama a `0` (*greedy decoding*): el modelo elige siempre el token más probable, reduciendo la lotería entre corridas.

### 3. Lección de arquitectura (para tu cuaderno físico 📓)
> **Regla de oro de agentes fiables:** *El LLM extrae; el código determinista decide.*  
> Nunca le pidas a un modelo de lenguaje que haga aritmética de fechas o decida si algo está vigente por "intuición". Oblígalo a devolverte datos estructurados (`JSON`) con `temperature: 0`, y pon las reglas binarias (como `año < año_actual` o `fecha < hoy_UTC`) en TypeScript puro (`src/validator.ts`). El modelo puede fallar un 5 % de las veces; un `if (maxYear < currentUtcYear)` no falla nunca.

### 4. Verificación
* `npm.cmd run typecheck` → `0` errores.
* `npm.cmd run nikko -- --eval --limit 5` → `50 s`, `0 €`, `5/5` instituciones evaluadas, `0` convocatorias cerradas en tabla, `0` contradicciones.
