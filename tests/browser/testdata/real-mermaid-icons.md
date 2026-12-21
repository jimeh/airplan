# Real Mermaid icon names

## Label boundaries

```mermaid
flowchart LR
  accTitle: fa:fa-car title
  accDescr: fa:fa-car description
  subgraph fa:fa-cloud Cloud
    A["Line one\nfa:fa-car Car"] --fa:fa-road--> B[Read/fa:fa-pen Write]
    B --> C[pre_fa:fa-ban post]
    C --> D["fa:fa-user <b>Bold</b>"]
    D --> E["fa:fa-user <small>Own</small>"]; click D "https://example.com/two#fa:fa-car"
    E --fa:fa-road <code>edge</code>--> F[fa:fa-user <code>unquoted</code>]
  end
  click A "https://example.com/#fa:fa-car"
```

## Mindmap icon lines

```mermaid
mindmap
  root((Topics))
    Books
    ::icon(fa fa-book) %% shelf
    Travel
    ::icon(car)
```

## Kanban icons

```mermaid
kanban
  todo[Todo]
    first[First]
    ::icon(fa fa-car)
    second[Second]@{ icon: 'mdi:fire' }
    third[Third]@{ icon: "simple-icons:github", priority: 'High' }
    fourth[Fourth]@{ icon: car }
```

## Icon names beside HTML tags

```mermaid
---
title: fa:fa-cab <b>Lot</b>
---
stateDiagram-v2
  accTitle: Use <code>fa:fa-car</code> here
  accDescr {
    fa:fa-car <b>description</b>
  }
  A : fa:fa-car Idle (parked) <code>state</code>
  A --> B : fa:fa-road go (now) <code>transition</code>
  note right of A
    fa:fa-pen first
    <code>note</code>
  end note
```

## Kanban metadata that mentions icons

```mermaid
kanban
  todo[Todo]
    first[fa:fa-car First]@{ ticket: icon:123 }
    second[Second]@{ assigned: 'Bob, icon: x', icon: car }
    third[Third]@{ label: "Fix \"a\", icon: size", priority: 'High' }
    fourth[Fourth]@{ label: 'Bob''s, icon: tool', icon: "mdi:fire" }
```

## Every type with icons in its labels

```mermaid
agentflow TB
  flow review["fa:fa-cloud Review"]
    gather["fa:fa-car Gather"]@{ shape: task }
  end
```

```mermaid
block-beta
  a["fa:fa-car Block"]
```

```mermaid
classDiagram
  class Car["fa:fa-car Vehicle"]
```

```mermaid
erDiagram
  CAR["fa:fa-car Vehicle"] {
    string make
  }
  CAR ||--o{ TRIP : "fa:fa-road makes"
```

```mermaid
flowchart-elk LR
  A[fa:fa-car Layered]
```

```mermaid
flowchart LR
  A[fa:fa-car Flow]
```

```mermaid
kanban
  todo[fa:fa-pen Todo]
    card[fa:fa-car Card]
```

```mermaid
mindmap
  root((fa:fa-cloud Topics))
    fa:fa-car Travel
```

```mermaid
requirementDiagram
  requirement car {
    id: 1
    text: "fa:fa-car Drives"
    risk: high
    verifymethod: test
  }
```

```mermaid
stateDiagram-v2
  state "fa:fa-car Parked" as A
```

```mermaid
swimlane-beta
  subgraph fa:fa-cloud Lane
    A[fa:fa-car Step]
  end
```

```mermaid
usecase-beta
  actor User("fa:fa-user Reader")
  Login("fa:fa-key Sign in")
  User --> Login
```
