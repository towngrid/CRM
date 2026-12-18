import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { PlansEditor } from "@/components/settings/plans-editor";
import { ScorePointsEditor } from "@/components/settings/score-points-editor";
import { IndustriesEditor } from "@/components/settings/industries-editor";
import { OutreachSettings } from "@/components/settings/outreach-settings";
import { ChecklistEditor } from "@/components/settings/checklist-editor";
import { CoachMessagesEditor } from "@/components/settings/coach-messages-editor";
import { TestCustomerCard } from "@/components/settings/test-customer";

const profileSchema = z.object({
  firstName: z.string().optional(),
  lastName: z.string().optional(),
  phone: z.string().optional(),
  workEmail: z.string().email("Please enter a valid email address").optional().or(z.literal("")),
  replyToEmail: z.string().email("Please enter a valid email address").optional().or(z.literal("")),
});

type ProfileFormData = z.infer<typeof profileSchema>;

export default function Settings() {
  const { toast } = useToast();
  const { user: authUser } = useAuth();

  const { data: user, isLoading } = useQuery<{
    id: string;
    email: string;
    workEmail?: string;
    replyToEmail?: string;
    firstName?: string;
    lastName?: string;
    phone?: string;
    role: string;
  }>({
    queryKey: ["/api/auth/user"],
  });

  const form = useForm<ProfileFormData>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      phone: "",
      workEmail: "",
      replyToEmail: "",
    },
  });

  useEffect(() => {
    if (user) {
      form.reset({
        firstName: user.firstName || "",
        lastName: user.lastName || "",
        phone: user.phone || "",
        workEmail: user.workEmail || "",
        replyToEmail: user.replyToEmail || "",
      });
    }
  }, [user, form]);

  const updateProfileMutation = useMutation({
    mutationFn: async (data: ProfileFormData) => {
      return apiRequest("PATCH", "/api/user/profile", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      toast({
        title: "Profile updated",
        description: "Your profile has been updated successfully.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update profile",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: ProfileFormData) => {
    updateProfileMutation.mutate(data);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    // The app frame doesn't scroll, so the page scrolls itself (Dec 1: the lower cards were out of reach).
    <div className="flex-1 min-h-0 overflow-y-auto" data-testid="settings-scroll">
    <div className="container mx-auto p-6 max-w-4xl">
      <div className="mb-6">
        <h1 className="text-3xl font-bold" data-testid="text-settings-title">Settings</h1>
        <p className="text-muted-foreground" data-testid="text-settings-subtitle">
          Manage your account settings and preferences
        </p>
      </div>

      <div className="space-y-6">
        <Card data-testid="card-account-info">
          <CardHeader>
            <CardTitle>Account Information</CardTitle>
            <CardDescription>Update your personal information</CardDescription>
          </CardHeader>
          <CardContent>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <div>
                  <label className="text-sm font-medium">Email</label>
                  <p className="text-sm text-muted-foreground" data-testid="text-account-email">{user?.email}</p>
                  <p className="text-xs text-muted-foreground mt-1">Email is managed by your Replit account</p>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="firstName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>First Name</FormLabel>
                        <FormControl>
                          <Input placeholder="John" {...field} data-testid="input-firstname" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="lastName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Last Name</FormLabel>
                        <FormControl>
                          <Input placeholder="Doe" {...field} data-testid="input-lastname" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <div>
                  <label className="text-sm font-medium">Role</label>
                  <p className="text-sm text-muted-foreground capitalize" data-testid="text-account-role">{user?.role}</p>
                </div>
                <FormField
                  control={form.control}
                  name="phone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Phone</FormLabel>
                      <FormControl>
                        <Input 
                          placeholder="(555) 123-4567" 
                          {...field} 
                          data-testid="input-phone"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="workEmail"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Email in your signature</FormLabel>
                      <FormControl>
                        <Input 
                          placeholder="seann@towngrid.contact" 
                          {...field} 
                          data-testid="input-work-email"
                        />
                      </FormControl>
                      <FormDescription>
                        Fills [Sales_Email] in email text (use seann@towngrid.contact). Cold emails are always sent from the Gmail connected in Settings → Outreach.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="replyToEmail"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Reply-To Email Address (not used for cold email)</FormLabel>
                      <FormControl>
                        <Input 
                          placeholder="seann@towngrid.contact" 
                          {...field} 
                          data-testid="input-reply-to-email"
                        />
                      </FormControl>
                      <FormDescription>
                        Leave blank. Replies to cold emails come back to the connected Gmail and appear in the Inbox automatically.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <Button 
                  type="submit" 
                  disabled={updateProfileMutation.isPending || !form.formState.isDirty}
                  data-testid="button-save-settings"
                >
                  {updateProfileMutation.isPending && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  Save Changes
                </Button>
              </form>
            </Form>
          </CardContent>
        </Card>

        {authUser?.role === "admin" && <PlansEditor />}
        {authUser?.role === "admin" && <IndustriesEditor />}
        {authUser?.role === "admin" && <OutreachSettings />}
        {authUser?.role === "admin" && <ChecklistEditor />}
        {authUser?.role === "admin" && <CoachMessagesEditor />}
        {authUser?.role === "admin" && <TestCustomerCard />}
        {authUser?.role === "admin" && <ScorePointsEditor />}
      </div>
    </div>
    </div>
  );
}
