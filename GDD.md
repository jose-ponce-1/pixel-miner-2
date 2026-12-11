# ZERO CORE — Game Design Document (GDD)

## 0. Ficha Técnica y Alcance

| Campo | Especificación |
| :--- | :--- |
| **Título** | *ZERO CORE* |
| **Género** | Incremental activo de minería 2D en cuadrícula con bucle riesgo/recompensa |
| **Duración objetivo** | 60–110 minutos hasta el final definitivo (+ modo infinito opcional post-créditos) |
| **Plataforma** | Web estática en GitHub Pages (`vite.config.ts` con `base: './'`) |
| **Stack** | Vite + TypeScript + HTML5 Canvas 2D (cero motores externos) + Web Audio API + `localStorage` |
| **Assets** | 100% procedurales en tiempo de ejecución (sprites `16×16`, fuente bitmap `5×7` y síntesis chiptune 8-bit) |
| **Persistencia** | Autoguardado en `localStorage` tras cada jornada y compra, con versión de esquema (`saveVersion`) y exportación/borrado |

---

## 1. Bucle Principal (Core Loop)

### 1.1 Tablero y Control Activo
- **Cuadrícula**: `22 × 14` bloques (`308` celdas de `16 × 16` px = `352 × 224` px en espacio lógico).
- **Control sin fatiga de clics**: Mantener pulsado y arrastrar el ratón (o dedo en táctil) ataca continuamente los bloques bajo el área de la herramienta equipada.
- **Atajos rápidos**: Cambio de herramienta con `1`, `2`, `3`, rueda del ratón o botones en pantalla; `E` para Extraer; `D` para Descender; `F` para Pantalla Completa; `M` para Silenciar.

### 1.2 Barra de Estabilidad / Energía ($E$)
Cada jornada comienza en un estrato inicial elegible (por defecto el máximo desbloqueado o el anterior) con $E = E_{\max}$ (base `100`).

- **Drenaje pasivo continuo**: $d_{\text{pasivo}}(s) = 2.0 + 0.35(s - 1)\;\text{E/s}$ según el estrato actual $s \in \{1..4\}$ (impide el farmeo pasivo infinito y mantiene el pulso arcade).
- **Coste por acción de herramienta**:
  - Pico de Precisión: `0.6 E / golpe`
  - Taladro de Barrido: `0.9 E / tick`
  - Lanzacargas Sísmicas: `4.5 E / carga`
- **Penalización por Roca Inestable**: `-2 E` por golpe directo y `-12 E` al romperla manualmente (mitigado por el nodo `N03`, y anulado por completo si la destruye una explosión, un Dron o el Lanzacargas Sísmicas).

### 1.3 Compuerta de Descenso y Decisión Riesgo / Recompensa
Al despejar el **35%** de los bloques del estrato actual (`108` bloques), se desbloquea la **Compuerta de Descenso** (en el Estrato 4 requiere además destruir los 4 Anclajes Rúnicos).

| Acción | Disponibilidad | Efecto en Bolsa y Multiplicador | Efecto en Estabilidad y Progreso |
| :--- | :--- | :--- | :--- |
| **Extraer Botín Seguro (`E`)** | En cualquier momento | Consolida el **100%** de $\text{Bolsa} \times M_{\text{descenso}}$ al Banco permanente. | Finaliza la jornada y abre el Árbol de Mejoras. |
| **Bajar un Estrato Más (`D`)** | Con Compuerta abierta ($s < 4$) | Mantiene la bolsa acumulada **en riesgo** y eleva $M_{\text{descenso}}$ (`×1.0 → ×1.5 → ×2.25 → ×3.38`). | Recupera $+35\%\,E_{\max}$ (hasta $+65\%$ con `N04`) y genera el tablero $s + 1$. |
| **Colapso ($E = 0$)** | Automático al agotarse $E$ | Rescata solo el **35%** de la bolsa (hasta **65%** con `N03`) sin perder desbloqueos previos. | Devuelve al taller con tensión real pero sin muros punitivos. |

---

## 2. Mecánicas Originales y Simples

### 2.1 Los 5 Tipos de Bloques y Entidades

| Tipo | ID | HP ($m_{\text{tipo}}$) | Valor base | Comportamiento y giro táctico |
| :--- | :--- | :---: | :---: | :--- |
| **Roca Base** | `rock` | `1.0×` | `1×` | Relleno excavable. Suma a la cuota del 35% y despeja rutas hacia vetas y geodas. |
| **Mena Valiosa** | `ore` | `1.6×` | `8×` | Mineral único por estrato (*Cobre Solar*, *Cobalto Vivo*, *Pirita Carmesí*, *Aethelita*). Romper varias seguidas (`< 1.5 s`) dispara un arpegio pentatónico ascendente. |
| **Veta Explosiva** | `volatile` | `0.7×` | `2×` | Tras `120 ms` de anticipación detona en `3×3` (ampliable), infligiendo `2.5× HP_base(s)`. Encadena otras vetas con $+15\%$ de valor por eslabón ($1.15^{k-1}$, tope `×4.0`). |
| **Geoda Aleatoria** | `geode` | `2.4×` | `4×` | Al abrirse dispara 1 de 4 efectos: **Lluvia de Gemas** (`24×` valor roca), **Bolsa de Aire** (`+25% E_max`), **Frenesí** (`6 s` con daño `×2` y `0` coste de acción) o **Pulso Sísmico** (`-50% HP` en `5×5`). |
| **Roca Inestable** | `unstable` | `1.2×` | `0×` (`5×` limpio) | Tiembla al acercar el cursor; picarla manualmente drena `E` (`-2 / -12`). **Giro táctico**: si la rompe una explosión, un Dron o el Lanzacargas, **no drena Estabilidad** y suelta un *Fragmento de Presión* (`5×` valor). |

**Distribución aproximada por estrato**:

| Estrato | `rock` | `ore` | `volatile` | `geode` | `unstable` |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **1 — Corteza de Ámbar** | `62%` | `16%` | `8%` | `4%` | `10%` |
| **2 — Grutas de Cobalto** | `57%` | `18%` | `9%` | `4%` | `12%` |
| **3 — Falla Carmesí** | `53%` | `19%` | `10%` | `5%` | `13%` |
| **4 — Santuario del Núcleo** | `48%` | `20%` | `11%` | `5%` | `16%` |

*(Nota: la mejora `N12` aumenta la densidad de `ore` a costa de `rock`; `N13` aumenta la frecuencia de `geode`.)*

### 2.2 Las 3 Herramientas Desbloqueables

1. **Pico de Precisión (`[1]` — Inicial)**
   - **Área**: `1` celda bajo el cursor.
   - **Cadencia / Daño / Coste**: `4.5 golpes/s`, daño `1.0×`, coste `0.6 E/golpe`.
   - **Estilo (Precisión/Crítico)**: Mecánica de **Punto Dulce**. Menas y geodas muestran un destello rítmico, y además cada 4.º golpe consecutivo sin tocar Roca Inestable garantiza un impacto crítico `×2.5` (ampliable con `N05`) con *hitstop* y chispas doradas.

2. **Taladro de Barrido (`[2]` — Desbloqueo en `N06`)**
   - **Área**: Arco direccional de `3` celdas (celda actual + `2` vecinas en la dirección del movimiento del cursor; ampliable a cruz de `5` celdas al tener `N07 Nv2`).
   - **Cadencia / Daño / Coste**: `5.0 ticks/s`, daño `0.65×` por celda alcanzada, coste `0.9 E/tick`.
   - **Estilo (Barrido en área)**: Máximo DPS agregado para limpiar roca base y abrir la Compuerta rápido; exige trazado cuidadoso alrededor de Rocas Inestables.

3. **Lanzacargas Sísmicas (`[3]` — Desbloqueo en `N08`)**
   - **Área**: Planta hasta `3` cargas activas sobre el tablero (`0.45 s` de cadencia entre disparos) que detonan en `3×3` tras `0.35 s`.
   - **Daño / Coste**: Daño `3.2×`, coste `4.5 E/carga`.
   - **Estilo (Explosivo)**: **Neutraliza Rocas Inestables** (cero drenaje y suelta *Fragmentos de Presión*) y detona en cadena con Vetas Explosivas para limpiar zonas densas de alto riesgo.

### 2.3 Automatización Progresiva (Drones) y los 4 Estratos

- **Drones Mineros** (`1` a `3` unidades vía `N09`, potenciados por `N10` y `N11`):
  - Orbitan de forma autónoma sobre la cuadrícula **sin consumir Estabilidad**.
  - Cadencia base `2.5 golpes/s`, daño `0.55×` base. Priorizan **Menas Valiosas** y **Rocas Inestables** (neutralizándolas sin penalización).
  - Con `N11 Protocolo Catalizador`, priorizan **Vetas Explosivas** adyacentes a menas y aplican onda en cruz (`+`) del `50%` de daño al romper cualquier bloque.

- **Los 4 Estratos y su Bono Permanente Global** (se otorga la primera vez que se completa la cuota del 35% y se extrae o desciende con éxito):

| Estrato | Nombre y Mineral | Bono Permanente Global | Pista del Misterio |
| :---: | :--- | :--- | :--- |
| **1** | **Corteza de Ámbar** (*Cobre Solar*) | `+25%` Daño global de herramientas y drones | *"Pulso rítmico detectado cada 5 s bajo la corteza."* |
| **2** | **Grutas de Cobalto** (*Cobalto Vivo*) | `+20% E_max` y `+15%` prob. de Crítico | *"Las vetas crecen orientadas hacia un eje geométrico."* |
| **3** | **Falla Carmesí** (*Pirita Carmesí*) | `+35%` Valor de todos los minerales | *"No es magma. La presión oscila como una respiración."* |
| **4** | **Santuario del Núcleo** (*Aethelita*) | Cierre de la historia + desbloqueo de **Modo Sobrecarga** (`×2` economía/velocidad) | Aloja el **Núcleo Cero**. |

### 2.4 Árbol de Mejoras Compacto (14 Nodos)

```text
                        [N01] Filo Templado (Nv 1-5)
           ┌───────────────────┼───────────────────┬───────────────────┐
           ▼                   ▼                   ▼                   ▼
   [N02] Tanque (1-5)   [N05] Ojo Mineral   [N09] Bahía Drones   [N12] Vetas Ricas
     ├──▶ [N03] Anclaje     │ (1-4)                │ (1-3)             │ (1-4)
     │    (1-3)             ▼                      ▼                   ▼
     └──▶ [N04] Válvula [N06] Taladro [2]   [N10] Turbina (1-4)  [N13] Resonancia
          (1-3)             │                      │                   (1-3)
                            ▼                      ▼
                        [N07] Cadena (1-4)  [N11] Protocolo
                            │                   Catalizador
                            ▼
                        [N08] Lanzacargas [3]
                            └──────────┬───────────┘
                                       ▼ (req: Estrato 4 + N08 + N09 Nv2)
                               [N14] Llave del Latido
```

| ID | Nodo | Nv | $C_0$ | Ratio $r$ | Requisito | Efecto por nivel |
| :--- | :--- | :---: | :---: | :---: | :--- | :--- |
| `N01` | **Filo Templado** | 5 | `60` | `2.15` | — | `+25%` daño base de herramientas |
| `N02` | **Tanque de Presión** | 5 | `75` | `2.15` | `N01 Nv1` | `+20` a $E_{\max}$ |
| `N03` | **Anclaje de Salvamento** | 3 | `150` | `2.40` | `N02 Nv1` | `+10%` rescate en colapso y `-25%` drenaje de `unstable` |
| `N04` | **Válvula de Descenso** | 3 | `450` | `2.60` | `N02 Nv2` | `+10%` recuperación de $E$ al bajar y `+0.25×` al salto de $M_{\text{descenso}}$ |
| `N05` | **Ojo de Mineral** | 4 | `120` | `2.25` | `N01 Nv1` | `+10%` prob. Punto Dulce y `+0.5×` multiplicador crítico |
| `N06` | **Taladro de Barrido** | 1 | `850` | — | `N05 Nv1` | Desbloquea herramienta `[2] Taladro de Barrido` |
| `N07` | **Reacción en Cadena** | 4 | `600` | `2.35` | `N06` | `+15%` bono de cadena explosiva/nv; `+1` radio en Nv2 y Nv4 |
| `N08` | **Lanzacargas Sísmicas** | 1 | `6,500` | — | `N07 Nv1` | Desbloquea herramienta `[3] Lanzacargas Sísmicas` |
| `N09` | **Bahía de Drones** | 3 | `1,200` | `3.20` | `N01 Nv2` | Despliega `1 / 2 / 3` Drones Mineros |
| `N10` | **Turbina de Dron** | 4 | `1,800` | `2.30` | `N09 Nv1` | `+35%` velocidad y daño de drones |
| `N11` | **Protocolo Catalizador** | 1 | `16,000` | — | `N10 Nv2` | Drones priorizan `volatile` junto a `ore` y golpean en cruz `+` |
| `N12` | **Vetas Ricas** | 4 | `90` | `2.30` | `N01 Nv1` | `+20%` valor mineral y `+4%` densidad de `ore` |
| `N13` | **Resonancia de Geoda** | 3 | `550` | `2.50` | `N12 Nv2` | `+50%` aparición de `geode` y `+30%` potencia de sus efectos |
| `N14` | **Llave del Latido** | 1 | `45,000` | — | E4 + `N08` + `N09 Nv2` | Permite dañar los Anclajes y el Núcleo Cero del Estrato 4 |

### 2.5 Meta y Misterio Final: *El Corazón del Abismo*
- En el centro del **Estrato 4** (`4 × 4` celdas) yace el **Núcleo Cero**, un artefacto geológico vivo protegido por **4 Anclajes Rúnicos** (`800 HP` cada uno) dispuestos en sus esquinas.
- **Mecánica de jefe-tablero**: Cada `5 s` el Núcleo emite un *Latido* visual y sonoro que recarga las Vetas Explosivas adyacentes y vuelve inestables `2` rocas aleatorias.
- **Resolución**: Al comprar `N14 Llave del Latido`, destruir los 4 Anclajes en una misma jornada desactiva el escudo del Núcleo (`3,500 HP`), que debe fracturarse antes de que $E$ caiga a `0`.
- **Clímax y cierre**: Al romperse ocurre un *hitstop* de `250 ms`, una onda cromática con los 16 colores de la paleta y un acorde final chiptune. Se revela que el Núcleo es una **cápsula-semilla estelar** latente que asciende a la superficie proyectando un haz turquesa. Se muestra la tarjeta de cierre (tiempo total, jornadas, mayor cadena explosiva y mineral total) con opción de *Nueva Partida* o *Modo Sobrecarga* (`×2` ritmo).

---

## 3. Matemáticas Base y Curva de Ritmo

### 3.1 Fórmulas Exactas de Simulación

- **Vida base del estrato $s \in \{1..4\}$**:
  $$\text{HP}_{\text{base}}(s) = \operatorname{round}\!\left(12 \cdot 2.8^{\,s-1}\right) \implies \{12,\; 34,\; 94,\; 263\}$$
- **Vida de un bloque**:
  $$\text{HP}(s, \text{tipo}) = \operatorname{round}\!\left(\text{HP}_{\text{base}}(s) \cdot m_{\text{tipo}}\right)$$
- **Daño efectivo por golpe**:
  $$\text{DMG} = 6 \cdot (1 + 0.25\,L_{N01}) \cdot M_{\text{estratos}} \cdot M_{\text{tool}} \cdot M_{\text{crit}} \cdot M_{\text{frenesí}}$$
  donde $M_{\text{estratos}} = 1.25$ tras completar el Estrato 1 (`1.0` antes), $M_{\text{crit}} = 2.5 + 0.5\,L_{N05}$ en golpe crítico (`1.0` normal) y $M_{\text{frenesí}} = 2.0$ durante el efecto de geoda (`1.0` fuera de él).
- **Valor de roca y minerales**:
  $$V_{\text{roca}}(s) = \operatorname{round}\!\left(2 \cdot 3.5^{\,s-1}\right) \implies \{2,\; 7,\; 25,\; 86\}$$
  $$V(s, \text{tipo}) = \operatorname{round}\!\left(V_{\text{roca}}(s) \cdot v_{\text{tipo}} \cdot (1 + 0.20\,L_{N12}) \cdot M_{\text{valor\_estratos}}\right)$$
  donde $M_{\text{valor\_estratos}} = 1.35$ tras completar el Estrato 3 (`1.0` antes), y $v_{\text{tipo}} \in \{1,\; 8,\; 2,\; 4,\; 5\}$ para `rock`, `ore`, `volatile`, `geode` y `unstable` (solo limpieza limpia).
- **Multiplicador de cadena explosiva (eslabón $k \ge 1$)**:
  $$M_{\text{cadena}}(k) = \min\!\left(4.0,\;\; 1.15^{\,k-1} \cdot (1 + 0.15\,L_{N07})\right)$$
- **Multiplicador de descenso ($d \in \{0..3\}$ descensos consecutivos en la jornada)**:
  $$M_{\text{descenso}}(d) = \left(1 + 0.50 + 0.25\,L_{N04}\right)^d$$
  *(Con $L_{N04}=0$: `×1.00`, `×1.50`, `×2.25`, `×3.38`.)*
- **Consolidación de créditos al terminar jornada**:
  $$\text{Créditos} = \operatorname{round}\!\left(\text{Bolsa} \cdot M_{\text{descenso}}(d) \cdot F_{\text{ext}}\right)$$
  con $F_{\text{ext}} = 1.0$ si se extrae voluntariamente, o $F_{\text{ext}} = 0.35 + 0.10\,L_{N03}$ si ocurre colapso.
- **Coste de mejoras de nivel $n$ (índice base $0$: primer nivel $n=0$)**:
  $$\text{Coste}(n) = \operatorname{roundNice}\!\left(C_0 \cdot r^{\,n}\right)$$
  donde $\operatorname{roundNice}(x)$ redondea al múltiplo de `5` si $x < 100$, de `10` si $x < 1\,000$, de `50` si $x < 10\,000$, y de `500` si $x \ge 10\,000$.

### 3.2 Curva de Ritmo (Primeros 15 Minutos y Arco Completo)

| Ventana | Jornadas | Ingreso esperado / run | Hitos desbloqueados | Sensación de progreso |
| :--- | :---: | :---: | :--- | :--- |
| **0:00 – 0:50** | Run 1 | `180 – 210 cr` | `N01 Nv1 (60)` + `N02 Nv1 (75)` | Rompes rocas en 2 golpes y compras 2 mejoras tras la 1.ª run. |
| **0:50 – 4:00** | Runs 2–4 | `320 – 550 cr` | `N12 Nv1 (90)`, `N05 Nv1 (120)`, `N01 Nv2 (130)`, `N03 Nv1 (150)` | Desbloqueo del Estrato 2 y primer descenso con `×1.5`. |
| **4:00 – 12:00** | Runs 5–9 | `900 – 1,650 cr` | `[2] Taladro de Barrido (850)` y primer `Dron Minero (1,200)` | Cambio total de ritmo antes del min 15: barrido fluido + automatización. |
| **12:00 – 45:00** | Runs 10–22 | `2,500 – 12,000 cr` | `N07`, `N08 Lanzacargas (6,500)`, `N09 Nv2-3`, Estrato 3 | Reacciones en cadena y descensos triples `E1→E2→E3`. |
| **45:00 – 90:00** | Runs 23–34 | `18,000 – 50,000 cr` | `N11 (16,000)`, `N14 (45,000)`, asalto al Estrato 4 | Descenso al Núcleo Cero y cierre completo del juego. |

---

## 4. Dirección Visual y Audio

### 4.1 Paleta Cerrada de 16 Colores (Alto Contraste)

| # | Hex | Nombre | Rol visual en el juego |
| :-: | :--- | :--- | :--- |
| 01 | `#0d0b16` | Negro Abisal | Fondo exterior (*letterbox*), contornos de sprites y sombra profunda |
| 02 | `#1b182e` | Pizarra Oscura | Fondo de paneles HUD y vacío detrás de bloques excavados |
| 03 | `#2f2a47` | Basalto | Roca base (Estrato 1–2) y bordes secundarios de UI |
| 04 | `#524b70` | Esquisto | Relieve de roca, marcos de botones y texto secundario |
| 05 | `#8682a6` | Plata Mate | Brillos de roca, cuadrícula y etiquetas informativas |
| 06 | `#e8e4f0` | Blanco Hueso | Texto principal, *hitflash* de impacto y números flotantes base |
| 07 | `#ffbe2e` | Ámbar Solar | Cobre Solar (E1), créditos, críticos y Punto Dulce |
| 08 | `#f26b21` | Naranja Veta | Vetas Explosivas (`volatile`), chispas y alertas de descenso |
| 09 | `#e62e4d` | Carmesí Alerta | Pirita Carmesí (E3), Roca Inestable (`unstable`) y peligro ($E < 20\%$) |
| 10 | `#7d1b49` | Vino Profundo | Sombra de Roca Inestable y fondo de Falla Carmesí |
| 11 | `#2ee68a` | Esmeralda Neón | Barra de Estabilidad sana, botón Extraer y Bolsa de Aire |
| 12 | `#148f6e` | Jade Oscuro | Sombra de barra de Estabilidad y circuito de Drones |
| 13 | `#29c5ff` | Cian Cobalto | Cobalto Vivo (E2), Drones Mineros y Lanzacargas Sísmicas |
| 14 | `#265cd6` | Azul Profundo | Sombra de Cobalto y fondo de Grutas de Cobalto |
| 15 | `#c94dff` | Violeta Geoda | Geodas (`geode`), Aethelita (E4) y Anclajes Rúnicos |
| 16 | `#ff7ad9` | Magenta Núcleo | Latido del Núcleo Cero, reflejos de Aethelita y clímax final |

### 4.2 Resolución Lógica `640×360`, Escalado y Nitidez
- **Resolución nativa del Canvas**: `640 × 360` px (`16:9`, divisor exacto de `1280×720` `×2`, `1920×1080` `×3`, `2560×1440` `×4` y `3840×2160` `×6`).
- **Cero mixels**: Todos los sprites `16×16`, partículas (`2×2` / `3×3`) y la fuente bitmap `5×7` se dibujan en coordenadas enteras sobre el Canvas `640×360`.
- **Reglas obligatorias de renderizado**:
  - JS: `ctx.imageSmoothingEnabled = false`.
  - CSS: `image-rendering: pixelated; image-rendering: crisp-edges;`.
  - **Escalado entero centrado**: Si `scale = Math.floor(Math.min(vw / 640, vh / 360)) >= 2`, el Canvas se escala exactamente a `640 * scale × 360 * scale` centrado sobre fondo `#0d0b16`.
  - **Fallback proporcional nítido**: Si la ventana es menor que `2×` (`< 1280×720`), se escala proporcionalmente con `Math.min(vw / 640, vh / 360)` manteniendo relación `16:9` y `image-rendering: pixelated`.
  - **Botón de Pantalla Completa**: Icono dedicado en el HUD superior (`Fullscreen API` + tecla `F`).

**Distribución del viewport `640 × 360`**:
- `0..640 × 0..44`: HUD superior (Barra de Estabilidad $E$, Estrato actual, Créditos en Banco, Volumen `M` y Fullscreen `F`).
- `16..384 × 56..296`: Marco (`8 px`) + Cuadrícula de excavación `22×14` (`352×224` px).
- `16..384 × 306..350`: Dock inferior (3 ranuras de herramienta `[1][2][3]` + estado de Drones activos).
- `396..624 × 56..350`: Panel táctico derecho (Progreso de cuota `35%`, Bolsa en riesgo × Multiplicador, efectos activos y botones `EXTRAER [E]` / `BAJAR [D]`).

### 4.3 Guía de Juice y Audio 8-bit Procedural
- **Juice visual**:
  - *Squash & Stretch*: Al golpear un bloque, su sprite se deforma a `(1.18, 0.84)` y recupera `(1.0, 1.0)` en `110 ms`.
  - *Hitflash*: Silueta sólida en `#e8e4f0` durante `2 frames` (`~33 ms`).
  - *Hitstop*: Congelación selectiva de la simulación visual (`25 ms` en Crítico, `40 ms` en Geoda o cadena `≥ 3`, `250 ms` al romper el Núcleo Cero).
  - *Screen Shake*: Basado en $\text{trauma}^2$, desplazando el tablero en píxeles enteros (`máx ±4 px`).
  - *Partículas*: Pool preasignado de `250` partículas (`2×2` y `3×3` con gravedad + anillos de onda expansiva de 1 px).
  - *Números flotantes*: `#e8e4f0` (daño normal), `#ffbe2e` (crítico / valor de mena), `#2ee68a` (recuperación de $E$), `#e62e4d` (drenaje de inestable).
- **Audio 8-bit procedural (Web Audio API)**:
  - Desbloqueado en el primer evento de puntero/teclado, sin archivos MP3/WAV externos.
  - Síntesis por osciladores `square`, `triangle`, `sawtooth` y buffer de ruido cuantizado:
    - *Golpe roca*: pulso `triangle` corto `140→70 Hz` (`45 ms`) + ruido filtrado.
    - *Crítico*: doble tono `square` `520→880 Hz` (`90 ms`).
    - *Racha de menas*: escala pentatónica ascendente (`C5, D5, E5, G5, A5, C6`) según combo `< 1.5 s`.
    - *Veta explosiva*: *blip* de advertencia (`120 ms`) + *sweep* grave `180→36 Hz` + ruido (`240 ms`).
    - *Roca inestable*: disonancia `sawtooth` descendente (`220→110 Hz`).
    - *Geoda / Compra / Descenso*: arpegios rápidos `square` de 3–4 notas.
    - *Núcleo Cero*: latido grave periódico y fanfarria polifónica de 4 voces al romperse.

---

## 5. Arquitectura de Carpetas y Módulos

```text
pixel-miner-2/
├── index.html                    # Contenedor centrado #0d0b16 + estilos pixelated
├── package.json                  # Scripts dev/build/test (Vite + TypeScript + Vitest)
├── tsconfig.json
├── vite.config.ts                # base: './' para despliegue estático en GitHub Pages
└── src/
    ├── main.ts                   # Arranque del loop RAF con timestep fijo y conexión UI/Render/Audio
    ├── sim/                      # Lógica pura determinista (CERO dependencias de DOM/Canvas/Audio)
    │   ├── types.ts              # Tipos de estado, bloques, herramientas, nodos, eventos de feedback
    │   ├── prng.ts               # Generador Mulberry32 determinista para mapas y loot
    │   ├── catalog.ts            # Definición de los 4 estratos, 5 bloques, 3 herramientas y 14 nodos
    │   ├── economy.ts            # Fórmulas de HP, daño, valor, cadenas, descensos y costes roundNice
    │   ├── board.ts              # Generación de cuadrícula 22×14 y núcleo del Estrato 4
    │   ├── engine.ts             # Step de simulación (drenaje, ataques, explosiones, drones, geodas)
    │   ├── save.ts               # Serialización/migración segura para localStorage
    │   └── __tests__/            # Suite Vitest: economía, cadenas, árbol de 14 nodos y progresión
    ├── render/                   # Capa visual 640×360 sin mixels
    │   ├── palette.ts            # Los 16 colores hex exactos y helpers de color por estrato
    │   ├── viewport.ts           # Escalado entero >=2x, fallback proporcional y Fullscreen API
    │   ├── sprites.ts            # Generador procedural de sprites 16×16 y fuente bitmap 5×7 en caché
    │   ├── particles.ts          # Pool fijo de partículas, números flotantes, hitstop y screen shake
    │   └── renderer.ts           # Dibujo de tablero, herramientas, drones, HUD y Árbol de Mejoras
    ├── audio/
    │   └── synth.ts              # Motor Web Audio API 8-bit procedural y tabla de SFX
    └── ui/
        ├── input.ts              # Puntero unificado ratón/táctil (mantener/arrastrar) + atajos teclado
        └── controller.ts         # Transiciones de pantalla (Excavación, Taller/Árbol, Final) y hit-testing
```

### Regla de Frontera Arquitectónica
`src/sim/` nunca importa `window`, `document`, `CanvasRenderingContext2D`, `localStorage` directo ni `AudioContext`. La simulación emite eventos declarativos (`HitEvent`, `ChainExplosionEvent`, `GeodeEvent`, `CollapseEvent`, `CoreBreakEvent`) que `src/render/` y `src/audio/` consumen para disparar *juice*, partículas y síntesis chiptune, permitiendo verificar toda la economía y reglas de juego mediante Vitest en Node.
