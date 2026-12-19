permit(principal, action == Action::"rescue", resource) when { context.owner };
permit(principal, action == Action::"revise", resource) when { context.admin };
permit(principal, action == Action::"redirect", resource) when { context.owner };
permit(principal, action == Action::"view", resource);
permit(principal, action == Action::"post", resource) when { context.admin };
permit(principal, action == Action::"claim", resource);
permit(principal, action == Action::"deliver", resource) when { context.owner };
permit(principal, action == Action::"release", resource) when { context.owner || context.admin };
