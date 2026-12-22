# Diagrams for the viewer

## Left to right with links

```mermaid
flowchart LR
  A[Start here] --> B[Collect the input] --> C[Validate it] --> D[Render pages] --> E[Upload objects] --> F[Print the URL]
  click A "https://example.com/plan"
  click B "javascript:alert(1)"
  click C "data:text/html,unsafe"
```

## Right to left

```mermaid
flowchart RL
  A[Start here] --> B[Collect the input] --> C[Validate it] --> D[Render pages] --> E[Upload objects] --> F[Print the URL]
```

## Fan-out down

```mermaid
flowchart TD
  R[Root node] --> A1[Child number one] & A2[Child number two] & A3[Child number three] & A4[Child number four] & A5[Child number five]
```

## Fan-out up

```mermaid
flowchart BT
  R[Root node] --> A1[Child number one] & A2[Child number two] & A3[Child number three] & A4[Child number four] & A5[Child number five]
```

## Mindmap

```mermaid
mindmap
  root((Topics))
    Books
      Fiction and stories
      Reference works
    Travel plans
      Train
      Car
    Music
      Classical concerts
    Sport
      Running far
```

## Sequence

```mermaid
sequenceDiagram
  participant Author
  participant CLI
  participant Service
  participant Storage
  Author->>CLI: upload plan.md
  CLI->>Service: render the document
  Service->>Storage: put objects
```

## Ticket board

```mermaid
---
config:
  kanban:
    ticketBaseUrl: "https://example.com/#TICKET#"
---
kanban
  todo[Todo]
    card[Write the plan]@{ ticket: 2038 }
```

## Small enough to fit

```mermaid
flowchart TD
  One --> Two
```
