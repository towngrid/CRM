// Settings → Test business: one click makes a made-up business to try things on safely.
import { useState } from "react";
import { Link } from "wouter";
import { Input } from "@/components/ui/input";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";

type TestCustomer = { name: string; existing: { contactId: string; dealId: string | null } | null; created?: boolean };

export function TestCustomerCard() {
  const { toast } = useToast();
  const { data } = useQuery<TestCustomer>({ queryKey: ["/api/admin/test-customer"] });
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const create = useMutation({
    mutationFn: async () => (await apiRequest("POST", "/api/admin/test-customer", { email: email.trim(), phone: phone.trim() })).json() as Promise<TestCustomer>,
    onSuccess: r => {
      toast({ title: r.created ? "Test business created" : "The test business already exists", description: r.name });
      for (const k of ["/api/admin/test-customer", "/api/contacts", "/api/deals"]) queryClient.invalidateQueries({ queryKey: [k] });
    },
    onError: () => toast({ title: "Not created", variant: "destructive" }),
  });
  if (!data) return null;
  const e = data.existing;
  return (
    <Card data-testid="card-test-customer">
      <CardHeader>
        <CardTitle>Test business</CardTitle>
        <CardDescription>
          A made-up business, <b>{data.name}</b>, for trying things safely: Seq Test, the Research tab, Pipeline stages,
          and Clients (move its deal to Won). Its email is your own address, its website is example.com, and its phone is a 555 number,
          so nothing can reach a real business. Safe to change or delete; this button makes it again.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-3 text-sm">
        {e ? (
          <>
            {e.dealId && <Link href={`/deal/${e.dealId}`} className="underline">Open its deal</Link>}
            <Link href="/contacts" className="underline">Find it in Contacts</Link>
            <Link href="/admin/sequence-test" className="underline">Use it in Seq Test</Link>
          </>
        ) : (
          <>
            <Input className="h-8 max-w-xs" type="email" placeholder="Its email: your own (optional)" value={email} onChange={e => setEmail(e.target.value)} />
            <Input className="h-8 max-w-[200px]" placeholder="Its phone: your own (optional)" value={phone} onChange={e => setPhone(e.target.value)} />
            <Button onClick={() => create.mutate()} disabled={create.isPending} data-testid="button-create-test-customer">Create the test business</Button>
            <p className="w-full text-xs text-muted-foreground">Leave empty to use your sign-in email and a 555 number. Only ever put your own email and phone here; Seq Test may send to that email.</p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
