# Real Mermaid features

## Labels, links, and icon names

```mermaid
flowchart LR
  A["Run <code>airplan</code> now"] --> B["$$\frac{a}{b}$$"]
  B --fa:fa-road-->C[fa:fa-car Car]
  C --> D["<small>Reader</small>"]
  A --> E["Unsafe <b onclick='alert(1)'>bold</b><script>alert(2)</script>"]
  A --> F["Frame <iframe srcdoc='<script>parent.alert(3)</script>'></iframe><img src='missing.png' onerror='alert(4)'>"]
  A --> G[Script link]
  A --> H[Data link]
  click A "https://example.com/fa:fa-car"
  click C "tel:+15550100"
  click G "javascript:alert(5)"
  click H "data:text/html,<script>alert(6)</script>"
```

## ELK layout

```mermaid
---
config:
  layout: elk
  elk:
    mergeEdges: true
---
flowchart TD
  Plan --> Review
  Plan --> Build
  Plan --> Test
  Review --> Ship
  Build --> Ship
  Test --> Ship
```

## Default layout

```mermaid
flowchart TD
  Plan --> Review
  Plan --> Build
  Plan --> Test
  Review --> Ship
  Build --> Ship
  Test --> Ship
```

## Hand-drawn look

```mermaid
---
config:
  look: handDrawn
---
flowchart LR
  Sketch --> Outline
```

## Literal icon name

```mermaid
sequenceDiagram
  Author->>Airplan: fa:fa-car message
```

## Mindmap icon

```mermaid
mindmap
  root((Topics))
    Books
    ::icon(fa fa-book)
    fa:fa-car Travel
```

## Ticket link

```mermaid
---
config:
  kanban:
    ticketBaseUrl: "https://example.com/#TICKET#"
---
kanban
  todo[Todo]
    card[Write the plan]@{ ticket: 2038 }
  done[Done]
    shipped[Ship the fix]
```

## Animated edge

```mermaid
flowchart LR
  Check e1@-->|"run <code>airplan</code>"| Upload["Open <code>plan.html</code>"]
  e1@{ animate: true }
```

## Gantt chart

```mermaid
gantt
  dateFormat YYYY-MM-DD
  section Plan
  Draft :draft, 2026-01-01, 10d
  Review :after draft, 5d
```

## Authored HTML

<div class="html-label"><code>not a diagram label</code></div>
