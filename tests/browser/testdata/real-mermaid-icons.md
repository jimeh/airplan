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
    D --> E[fa:fa-__proto__ Own]; click D "https://example.com/two#fa:fa-car"
  end
  click A "https://example.com/#fa:fa-car"
```

## Icon lines and metadata

```mermaid
mindmap
  root((Topics))
    Books
    ::icon(fa fa-book) %% shelf
    Travel
    ::icon(mdi:fire)
```

```mermaid
kanban
  todo[Todo]
    first[fa:fa-pen First]@{ ticket: icon:123 }
    ::icon(fa fa-car)
    second[Second]@{ icon: 'mdi:fire', assigned: 'Bob, icon: x' }
    third[Third]@{ icon: "simple-icons:github", priority: 'High' }
```

## Icon names in IDs and URLs

```mermaid
kanban
  fa:fa-user Team
    Task 1
  fa:fa-server Team
    Task 2
```

```mermaid
flowchart LR
  subgraph fa:fa-cloud
    A[API]
  end
  subgraph fa:fa-database
    B[Store]
  end
  fa:fa-user --> A
  C@{ img: "https://example.com/fa:fa-car.svg", label: "Vehicle", h: 40 }
```

```mermaid
classDiagram
  class `fa:fa-car Car`
  `fa:fa-car Car` --> Road
  link `fa:fa-car Car` "https://example.com/car"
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
